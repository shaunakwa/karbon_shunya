// Local API and static server: accounts and sessions (SQLite), shared audit storage and the AI drafting call.
import { createServer } from 'node:http'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import Anthropic from '@anthropic-ai/sdk'
import { SAMPLE, BLANK, upgrade } from '../src/audit/sample.js'
import { SAMPLE_XYZ } from '../src/audit/sample_xyz.js'
import { draft, provider } from './ai.mjs'
import { reportPdf } from './pdf.mjs'
import { applyEdit } from '../src/audit/rules.js'

const root = fileURLToPath(new URL('..', import.meta.url))
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'))

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.csv': 'text/csv', '.pdf': 'application/pdf', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const MAX_BODY = 2 * 1024 * 1024
const AUDITOR_ONLY = ['ai', 'approval']
const SESSION_MS = 8 * 60 * 60 * 1000
const fail = (status, message) => Object.assign(new Error(message), { status })

// Accounts are seeded from .env on every start, so the passwords there are the source of truth.
const SEED_USERS = [
  { username: 'manager', name: 'Ramesh Nandkumar', role: 'manager', env: 'MANAGER_PASSWORD' },
  { username: 'auditor', name: 'Priya Sharma', role: 'auditor', env: 'AUDITOR_PASSWORD' },
]

export const hashPassword = (password) => {
  const salt = randomBytes(16).toString('hex')
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
}
export const verifyPassword = (password, stored) => {
  const [, salt, hex] = String(stored).split('$')
  const want = Buffer.from(hex ?? '', 'hex')
  const got = scryptSync(password, salt ?? '', 64)
  return want.length === got.length && timingSafeEqual(got, want)
}
const DUMMY_HASH = hashPassword(randomBytes(12).toString('hex')) // checked when the user is unknown, so timing does not reveal accounts

export function start({ port = Number(process.env.PORT) || 8787, database = join(root, 'private', 'audit.db') } = {}) {
  if (database !== ':memory:') mkdirSync(resolve(database, '..'), { recursive: true })
  const db = new DatabaseSync(database)
  db.exec('CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, data TEXT NOT NULL)')
  db.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('manager', 'auditor')),
    password_hash TEXT NOT NULL)`)
  db.exec('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, username TEXT NOT NULL, expires INTEGER NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO audit VALUES (1, 1, ?)').run(JSON.stringify(SAMPLE))
  // An audit saved by an earlier version is upgraded; the previous copy is kept in audit_backup.
  db.exec('CREATE TABLE IF NOT EXISTS audit_backup (at TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL)')
  const stored = db.prepare('SELECT version, data FROM audit').get()
  const current = JSON.stringify(upgrade(JSON.parse(stored.data)))
  if (current !== JSON.stringify(JSON.parse(stored.data))) {
    db.prepare('INSERT INTO audit_backup VALUES (?, ?, ?)').run(new Date().toISOString(), stored.version, stored.data)
    db.prepare('UPDATE audit SET version = version + 1, data = ?').run(current)
  }
  for (const u of SEED_USERS) {
    const password = process.env[u.env]
    if (!password) continue
    db.prepare(`INSERT INTO users (username, name, role, password_hash) VALUES (?, ?, ?, ?)
      ON CONFLICT(username) DO UPDATE SET name = excluded.name, role = excluded.role, password_hash = excluded.password_hash`)
      .run(u.username, u.name, u.role, hashPassword(password))
  }
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now())

  const read = () => { const row = db.prepare('SELECT version, data FROM audit').get(); return { version: row.version, audit: JSON.parse(row.data) } }
  const write = (audit) => { db.prepare('UPDATE audit SET version = version + 1, data = ?').run(JSON.stringify(audit)); return read() }
  const attempts = new Map()

  const token = (req) => /(?:^|;\s*)ks=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1]
  const publicUser = (u) => ({ username: u.username, name: u.name, role: u.role })
  // The signed-in user, or null. Expired sessions are removed when found.
  function currentUser(req) {
    const t = token(req)
    if (!t) return null
    const s = db.prepare('SELECT username, expires FROM sessions WHERE token = ?').get(t)
    if (!s) return null
    if (s.expires < Date.now()) { db.prepare('DELETE FROM sessions WHERE token = ?').run(t); return null }
    const u = db.prepare('SELECT username, name, role FROM users WHERE username = ?').get(s.username)
    return u ? publicUser(u) : null
  }

  async function body(req) {
    // JSON only: a cross-site form post cannot send this content type.
    if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415, 'Send JSON')
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > MAX_BODY) throw fail(413, 'Request is too large')
      chunks.push(chunk)
    }
    try { return JSON.parse(Buffer.concat(chunks).toString() || '{}') } catch { throw fail(400, 'Invalid JSON') }
  }

  const valid = (a) => a && typeof a === 'object' && Object.entries(SAMPLE).every(([key, sample]) => {
    if (AUDITOR_ONLY.includes(key)) return true
    if (Array.isArray(sample)) return Array.isArray(a[key]) && a[key].every((r) => r && typeof r === 'object')
    return typeof a[key] === typeof sample && a[key] !== null
  }) && Array.isArray(a.pm.readings) && Array.isArray(a.meta.lines)

  async function api(req, res, path) {
    const send = (data, status = 200, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(data)) }

    if (path === '/api/login' && req.method === 'POST') {
      const { username, password } = await body(req)
      const key = String(username ?? '').trim().toLowerCase().slice(0, 64)
      const recent = (attempts.get(key) ?? []).filter((t) => Date.now() - t < 60000)
      if (recent.length >= 10) throw fail(429, 'Too many attempts. Wait a minute.')
      const row = db.prepare('SELECT * FROM users WHERE username = ?').get(key)
      const ok = typeof password === 'string' && password.length > 0 && verifyPassword(password, row?.password_hash ?? DUMMY_HASH)
      if (!row || !ok) {
        attempts.set(key, [...recent, Date.now()])
        throw fail(401, 'Wrong username or password')
      }
      attempts.delete(key)
      const id = randomBytes(32).toString('hex')
      db.prepare('INSERT INTO sessions (token, username, expires) VALUES (?, ?, ?)').run(id, row.username, Date.now() + SESSION_MS)
      return send({ user: publicUser(row) }, 200, { 'Set-Cookie': `ks=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}` })
    }

    const user = currentUser(req)
    const role = user?.role
    if (path === '/api/me') return send({ user, ai: provider() })
    if (!role) throw fail(401, 'Sign in first')
    if (path === '/api/logout' && req.method === 'POST') {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token(req))
      return send({}, 200, { 'Set-Cookie': 'ks=; Path=/; Max-Age=0' })
    }
    if (path === '/api/report.pdf' && req.method === 'GET') {
      let pdf
      try { pdf = await reportPdf(`http://127.0.0.1:${server.address().port}/`, token(req)) } catch (e) {
        console.error(e.message)
        throw fail(500, 'The server could not build the PDF. Run "npx playwright install chromium" once, or use Print.')
      }
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="karbon-shunya-audit-report.pdf"', 'Cache-Control': 'no-store' })
      return res.end(pdf)
    }
    if (path === '/api/audit' && req.method === 'GET') return send(read())
    if (path === '/api/audit' && req.method === 'PUT') {
      const { version, audit } = await body(req)
      const now = read()
      if (version !== now.version) throw fail(409, 'Someone else saved first. Reload the page.')
      if (!valid(audit)) throw fail(400, 'The audit data is incomplete')
      return send(write(applyEdit(role, now.audit, audit)))
    }
    if (path === '/api/reset' && req.method === 'POST') {
      if (role !== 'auditor') throw fail(403, 'Only the auditor can reset the audit')
      const { kind } = await body(req)
      return send(write(kind === 'blank' ? BLANK : kind === 'xyz' ? SAMPLE_XYZ : SAMPLE))
    }
    if (path === '/api/approve' && req.method === 'POST') {
      if (role !== 'auditor') throw fail(403, 'Only the auditor can issue the report')
      const { name, aea, designation } = await body(req)
      if (typeof name !== 'string' || !name.trim()) throw fail(400, 'Enter the signing auditor name')
      if (typeof aea !== 'string' || !aea.trim()) throw fail(400, 'Enter the accreditation number')
      return send(write({ ...read().audit, approval: { by: name.trim().slice(0, 100), aea: aea.trim().slice(0, 40), designation: typeof designation === 'string' ? designation.trim().slice(0, 100) : '', at: new Date().toISOString() } }))
    }
    if (path === '/api/ai' && req.method === 'POST') {
      if (role !== 'auditor') throw fail(403, 'Only the auditor can run AI drafting')
      await body(req)
      const before = read()
      const ai = await draft(before.audit)
      const now = read()
      if (now.version !== before.version) throw fail(409, 'The data changed while drafting. Run it again.')
      return send(write({ ...now.audit, ai, approval: null }))
    }
    throw fail(404, 'Not found')
  }

  function file(req, res, path) {
    const dist = join(root, 'dist')
    let target = resolve(dist, `.${path}`)
    if (target !== dist && !target.startsWith(dist + sep)) throw fail(403, 'Forbidden')
    if (existsSync(target) && statSync(target).isDirectory()) {
      if (!path.endsWith('/')) { res.writeHead(301, { Location: `${path}/` }); return res.end() }
      target = join(target, 'index.html')
    }
    if (!existsSync(target)) throw fail(404, 'Not found. Run "npm run build" first.')
    res.writeHead(200, { 'Content-Type': TYPES[extname(target)] ?? 'application/octet-stream' })
    res.end(readFileSync(target))
  }

  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      if (path.startsWith('/api/')) await api(req, res, path)
      else file(req, res, path)
    } catch (e) {
      let status = e.status ?? 500
      let message = e.message
      // Upstream API errors must not look like our own session errors.
      if (e instanceof Anthropic.APIError) {
        status = 502
        message = e instanceof Anthropic.AuthenticationError ? 'Claude rejected the API key. Check .env and restart.'
          : e instanceof Anthropic.RateLimitError ? 'Claude rate limit reached. Try again shortly.' : `Claude API error: ${e.message}`
      }
      if (status >= 500) console.error(e.message)
      if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: message }))
    }
  })
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ server, db, url: `http://127.0.0.1:${server.address().port}/` })))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await start()
  console.log(`Karbon Shunya running at ${url}app/`)
  console.log(provider() ? `AI drafting: ${provider()}` : 'No API key in .env: AI drafting is off.')
}

// Local API and static server: login, shared audit storage (SQLite) and the AI drafting call.
import { createServer } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import Anthropic from '@anthropic-ai/sdk'
import { SAMPLE, BLANK } from '../src/audit/sample.js'
import { draft, provider } from './ai.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'))

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.csv': 'text/csv', '.pdf': 'application/pdf', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const MAX_BODY = 2 * 1024 * 1024
const AUDITOR_ONLY = ['ai', 'approval']
const fail = (status, message) => Object.assign(new Error(message), { status })

export function start({ port = Number(process.env.PORT) || 8787, database = join(root, 'private', 'audit.db') } = {}) {
  if (database !== ':memory:') mkdirSync(resolve(database, '..'), { recursive: true })
  const db = new DatabaseSync(database)
  db.exec('CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, data TEXT NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO audit VALUES (1, 1, ?)').run(JSON.stringify(SAMPLE))
  const read = () => { const row = db.prepare('SELECT version, data FROM audit').get(); return { version: row.version, audit: JSON.parse(row.data) } }
  const write = (audit) => { db.prepare('UPDATE audit SET version = version + 1, data = ?').run(JSON.stringify(audit)); return read() }
  const sessions = new Map()
  const attempts = new Map()

  const passwords = () => ({ manager: process.env.MANAGER_PASSWORD, auditor: process.env.AUDITOR_PASSWORD })
  const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
  const token = (req) => /(?:^|;\s*)ks=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1]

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
      const { role, password } = await body(req)
      const recent = (attempts.get(role) ?? []).filter((t) => Date.now() - t < 60000)
      if (recent.length >= 10) throw fail(429, 'Too many attempts. Wait a minute.')
      const expected = Object.hasOwn(passwords(), role) ? passwords()[role] : null
      if (!expected || typeof password !== 'string' || !same(password, expected)) {
        attempts.set(role, [...recent, Date.now()])
        throw fail(401, 'Wrong role or password')
      }
      const id = randomBytes(32).toString('hex')
      sessions.set(id, role)
      return send({ role }, 200, { 'Set-Cookie': `ks=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` })
    }
    const role = sessions.get(token(req))
    if (path === '/api/me') return send({ role: role ?? null, ai: provider() })
    if (!role) throw fail(401, 'Sign in first')
    if (path === '/api/logout' && req.method === 'POST') { sessions.delete(token(req)); return send({}, 200, { 'Set-Cookie': 'ks=; Path=/; Max-Age=0' }) }
    if (path === '/api/audit' && req.method === 'GET') return send(read())
    if (path === '/api/audit' && req.method === 'PUT') {
      const { version, audit } = await body(req)
      const now = read()
      if (version !== now.version) throw fail(409, 'Someone else saved first. Reload the page.')
      if (!valid(audit)) throw fail(400, 'The audit data is incomplete')
      const next = { ...audit }
      if (role !== 'auditor') {
        next.ai = now.audit.ai
        // Only the auditor accepts a measure; an edited measure goes back to draft.
        next.encon = audit.encon.map((m) => (now.audit.encon.some((o) => JSON.stringify(o) === JSON.stringify(m)) ? m : { ...m, status: 'draft' }))
      }
      // Any change to the content withdraws an earlier sign-off.
      const content = (a) => JSON.stringify({ ...a, approval: null })
      next.approval = content(next) === content(now.audit) ? now.audit.approval : null
      return send(write(next))
    }
    if (path === '/api/reset' && req.method === 'POST') {
      if (role !== 'auditor') throw fail(403, 'Only the auditor can reset the audit')
      const { kind } = await body(req)
      return send(write(kind === 'blank' ? BLANK : SAMPLE))
    }
    if (path === '/api/approve' && req.method === 'POST') {
      if (role !== 'auditor') throw fail(403, 'Only the auditor can issue the report')
      const { name } = await body(req)
      if (typeof name !== 'string' || !name.trim()) throw fail(400, 'Enter the signing auditor name')
      return send(write({ ...read().audit, approval: { by: name.trim().slice(0, 100), at: new Date().toISOString() } }))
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

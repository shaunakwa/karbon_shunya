// Server wiring: password accounts, sessions, role rules and the Gemini drafting call (Gemini is stubbed).
import { test } from 'node:test'
import assert from 'node:assert/strict'

Object.assign(process.env, { MANAGER_PASSWORD: 'manager-pass-1', AUDITOR_PASSWORD: 'auditor-pass-1', GEMINI_API_KEY: 'test-key', ANTHROPIC_API_KEY: '' })
const { start, hashPassword, verifyPassword } = await import('./index.mjs')

const realFetch = globalThis.fetch
const gemini = []
globalThis.fetch = (url, opts) => {
  if (!String(url).includes('generativelanguage.googleapis.com')) return realFetch(url, opts)
  gemini.push({ url: String(url), key: opts.headers['x-goog-api-key'] })
  return Promise.resolve(new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ executiveSummary: 'Drafted by the stub' }) }] }, finishReason: 'STOP' }],
    modelVersion: 'gemini-3.6-flash',
  }), { headers: { 'Content-Type': 'application/json' } }))
}

const { server, db, url } = await start({ port: 0, database: ':memory:' })
test.after(() => { globalThis.fetch = realFetch; server.close(); db.close() })

const call = (path, { method = 'GET', body, cookie } = {}) => realFetch(url + path, {
  method,
  headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
  body: body ? JSON.stringify(body) : undefined,
})
const login = async (username, password) => {
  const res = await call('api/login', { method: 'POST', body: { username, password } })
  return { res, cookie: res.headers.get('set-cookie')?.split(';')[0] }
}

test('password hashes verify and never store the plain password', () => {
  const stored = hashPassword('s3cret')
  assert.ok(stored.startsWith('scrypt$'))
  assert.ok(!stored.includes('s3cret'))
  assert.equal(verifyPassword('s3cret', stored), true)
  assert.equal(verifyPassword('wrong', stored), false)
})

test('wrong password and unknown user are both refused', async () => {
  assert.equal((await login('auditor', 'nope')).res.status, 401)
  assert.equal((await login('nobody', 'auditor-pass-1')).res.status, 401)
  assert.equal((await login('auditor', '')).res.status, 401)
})

test('seeded accounts sign in and the session cookie is HttpOnly', async () => {
  const { res, cookie } = await login('Auditor', 'auditor-pass-1')
  assert.equal(res.status, 200)
  assert.match(cookie, /^ks=[a-f0-9]{64}$/)
  assert.match(res.headers.get('set-cookie'), /HttpOnly/)
  const me = await (await call('api/me', { cookie })).json()
  assert.equal(me.user.role, 'auditor')
  assert.equal(me.ai, 'Google Gemini')
})

test('pages need a session', async () => {
  assert.equal((await call('api/audit')).status, 401)
  assert.equal((await call('api/me')).status, 200)
  assert.equal((await (await call('api/me')).json()).user, null)
})

test('only the auditor can run AI drafting, and it uses the Gemini key', async () => {
  const manager = (await login('manager', 'manager-pass-1')).cookie
  const denied = await call('api/ai', { method: 'POST', body: {}, cookie: manager })
  assert.equal(denied.status, 403)
  assert.equal(gemini.length, 0)

  const auditor = (await login('auditor', 'auditor-pass-1')).cookie
  const res = await call('api/ai', { method: 'POST', body: {}, cookie: auditor })
  assert.equal(res.status, 200)
  const saved = await res.json()
  assert.equal(saved.audit.ai.executiveSummary, 'Drafted by the stub')
  assert.equal(saved.audit.ai.model, 'gemini-3.6-flash')
  assert.match(gemini[0].url, /models\/gemini-3\.6-flash:generateContent$/)
  assert.equal(gemini[0].key, 'test-key')
})

test('logout ends the session on the server, not just in the browser', async () => {
  const { cookie } = await login('manager', 'manager-pass-1')
  assert.equal((await call('api/audit', { cookie })).status, 200)
  assert.equal((await call('api/logout', { method: 'POST', body: {}, cookie })).status, 200)
  assert.equal((await call('api/audit', { cookie })).status, 401)
})

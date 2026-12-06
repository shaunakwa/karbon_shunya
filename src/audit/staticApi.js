// Stands in for the server on GitHub Pages: no passwords, no AI, data stays in this browser.
import { applyEdit } from './rules.js'
import { BLANK, SAMPLE, upgrade } from './sample.js'
import { SAMPLE_JSW } from './sample_jsw.js'

const KEY = 'karbon-audit-demo'
const NAMES = { manager: 'Ramesh Nandkumar', auditor: 'Priya Sharma' }
const fail = (status, message) => Object.assign(new Error(message), { status })
const load = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s?.audit?.meta && s.version) return { ...s, audit: upgrade(s.audit) }
  } catch { /* corrupt or blocked storage: start fresh */ }
  return { role: null, version: 1, audit: SAMPLE }
}
let state

export async function staticApi(path, body) {
  state ??= load()
  const save = (change) => {
    state = { ...state, ...change }
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { throw fail(500, 'This browser cannot store your changes.') }
  }
  const store = (audit) => { save({ version: state.version + 1, audit }); return { version: state.version, audit: structuredClone(state.audit) } }
  const auditorOnly = () => { if (state.role !== 'auditor') throw fail(403, 'Only the auditor can do this') }

  const user = () => (state.role ? { username: state.role, name: NAMES[state.role], role: state.role } : null)
  if (path === 'me') return { user: user(), ai: null }
  if (path === 'login') { save({ role: body.role === 'auditor' ? 'auditor' : 'manager' }); return { user: user() } }
  if (path === 'logout') { save({ role: null }); return {} }
  if (!state.role) throw fail(401, 'Sign in first')
  if (path === 'audit' && body === undefined) return { version: state.version, audit: structuredClone(state.audit) }
  if (path === 'audit') {
    if (body.version !== state.version) throw fail(409, 'The data changed. Reload the page.')
    return store(applyEdit(state.role, state.audit, body.audit))
  }
  if (path === 'reset') { auditorOnly(); return store(body.kind === 'blank' ? BLANK : body.kind === 'jsw' ? SAMPLE_JSW : SAMPLE) }
  if (path === 'approve') {
    auditorOnly()
    if (typeof body.name !== 'string' || !body.name.trim()) throw fail(400, 'Enter the signing auditor name')
    if (typeof body.aea !== 'string' || !body.aea.trim()) throw fail(400, 'Enter the accreditation number')
    return store({ ...state.audit, approval: { by: body.name.trim().slice(0, 100), aea: body.aea.trim().slice(0, 40), designation: typeof body.designation === 'string' ? body.designation.trim().slice(0, 100) : '', at: new Date().toISOString() } })
  }
  throw fail(400, 'AI drafting is not available in the online demo. Run the app locally to use it.')
}

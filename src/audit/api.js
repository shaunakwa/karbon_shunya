import { useCallback, useEffect, useRef, useState } from 'react'
import { staticApi } from './staticApi.js'

// GitHub Pages serves files only, so the published site runs as a browser-only demo.
export const STATIC = location.hostname.endsWith('.github.io')

export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  if (STATIC) return staticApi(path, body)
  const res = await fetch(new URL(`../api/${path}`, location.href), {
    method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(data?.error ?? 'The server is not reachable. Start it with "npm start".'), { status: res.status })
  return data
}

// The shared audit: edits show at once and are saved one request at a time.
export function useAudit(role) {
  const [audit, setAudit] = useState(null)
  const [status, setStatus] = useState('')
  const state = useRef({ version: 0, audit: null, dirty: false, saving: null, timer: null })

  const accept = useCallback((data) => {
    Object.assign(state.current, { version: data.version, audit: data.audit, dirty: false })
    setAudit(data.audit)
  }, [])
  const load = useCallback(() => api('audit').then((d) => { accept(d); setStatus('') }, (e) => setStatus(e.message)), [accept])
  useEffect(() => { if (role) load() }, [role, load])

  const flush = useCallback(async () => {
    const s = state.current
    clearTimeout(s.timer)
    if (s.saving) await s.saving
    if (!s.dirty) return
    s.dirty = false
    setStatus('Saving…')
    s.saving = api('audit', { version: s.version, audit: s.audit }, 'PUT').then((data) => {
      s.version = data.version
      // Keep newer typing; otherwise take the server's copy, which applies role rules.
      if (!s.dirty) { s.audit = data.audit; setAudit(data.audit) }
      setStatus('Saved')
    }, (e) => { s.dirty = e.status !== 409; setStatus(`Not saved: ${e.message}`) }).finally(() => { s.saving = null })
    await s.saving
  }, [])

  const update = useCallback((change) => {
    const s = state.current
    const next = structuredClone(s.audit)
    change(next)
    s.audit = next
    s.dirty = true
    setAudit(next)
    clearTimeout(s.timer)
    s.timer = setTimeout(flush, 700)
  }, [flush])

  const action = useCallback(async (path, body = {}) => { await flush(); accept(await api(path, body)) }, [flush, accept])
  return { audit, status, update, action, reload: load, flush }
}

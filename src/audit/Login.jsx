import { useState } from 'react'
import Brand from '../Brand.jsx'
import { STATIC, api } from './api.js'

const ROLES = [
  ['manager', 'Energy Manager', 'Enter plant, energy and machine data. View results and the report.'],
  ['auditor', 'Auditor', 'Review data, run AI drafting, accept measures and sign off the report.'],
]

export default function Login({ onEnter, offline }) {
  const [role, setRole] = useState('manager')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { await api('login', { role, password }); await onEnter() } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <div className="login">
      <div className="login-brand">
        <Brand href="../" />
        <div>
          <p className="kicker">Energy and carbon audits for manufacturing plants</p>
          <h2>From meter reading to signed audit report.</h2>
          <ul className="points"><li>Every calculation shown with its formula</li><li>AI drafts the narrative, the auditor decides</li><li>11-section report with Form 1 and Form 2</li></ul>
        </div>
        <p className="muted">Final-year project prototype.</p>
      </div>
      <form className="login-form" onSubmit={submit}>
        <div>
          <a className="back" href="../">← Home</a>
          <h1>Sign in to your plant</h1>
          <fieldset className="roles">
            <legend className="sr">Role</legend>
            {ROLES.map(([id, name, desc]) => (
              <label key={id} className="role">
                <input type="radio" name="role" checked={role === id} onChange={() => { setRole(id); setError('') }} />
                <b>{name}</b><span>{desc}</span>
              </label>
            ))}
          </fieldset>
          {STATIC ? <p className="muted">Online demo on synthetic data: no password needed, changes stay in this browser, and AI drafting is off.</p> : (
            <label className="pass">Password
              <span><input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" className="ghost" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span>
            </label>
          )}
          {(error || offline) && <p className="problem" role="alert">{error || offline}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </div>
  )
}

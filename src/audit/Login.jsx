import { useState } from 'react'
import Brand from '../Brand.jsx'
import { STATIC, api } from './api.js'
import '../css/login.css'

const DEMO_ROLES = [
  ['manager', 'Energy Manager', 'Enter plant, energy and machine data.'],
  ['auditor', 'Auditor', 'Review data, run AI drafting, sign off the report.'],
]
const ACCOUNTS = [
  { username: 'manager', label: 'Energy Manager', desc: 'Plant, energy and machine data' },
  { username: 'auditor', label: 'Auditor', desc: 'Review, AI drafting and sign-off' },
]
const POINTS = ['Every calculation shown with its formula', 'AI drafts the narrative, the auditor decides', '11-section report with Form 1, 2 and 3']
const SCOPES = [['Scope 1', 62, '0s'], ['Scope 2', 84, '.12s'], ['Scope 3', 46, '.24s'], ['Energy', 96, '.36s'], ['Machines', 70, '.48s']]

function Hero() {
  return (
    <div className="lg-hero">
      <div className="lg-orbs" aria-hidden="true"><i /><i /><i /></div>
      <div className="lg-grid" aria-hidden="true" />
      <div className="lg-top">
        <Brand href="../" />
        <a className="lg-back" href="../">← Home</a>
      </div>
      <div className="lg-copy">
        <p className="lg-kicker">Energy and carbon audits for manufacturing plants</p>
        <h1 className="lg-title">From meter reading to <span>signed audit report.</span></h1>
        <ul className="lg-points">{POINTS.map((p, i) => <li key={p} style={{ '--d': `${0.2 + i * 0.12}s` }}>{p}</li>)}</ul>
      </div>
      <div className="lg-chart" aria-hidden="true">
        <div className="lg-bars">{SCOPES.map(([label, h, d]) => (
          <div key={label} className="lg-col"><span className="lg-bar" style={{ '--h': `${h}%`, '--d': d }} /><small>{label}</small></div>
        ))}</div>
        <svg viewBox="0 0 300 60" preserveAspectRatio="none"><path className="lg-line" d="M0 48 C30 40 50 52 80 30 S130 36 160 22 S220 30 250 12 S290 8 300 6" /></svg>
      </div>
      <p className="lg-foot">Final-year project prototype.</p>
    </div>
  )
}

export default function Login({ onEnter, offline }) {
  const [username, setUsername] = useState('manager')
  const [password, setPassword] = useState('')
  // username holds the selected account; the default is the Energy Manager.
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)

  const signIn = async (payload) => {
    setBusy(true); setError('')
    try { await api('login', payload); await onEnter() } catch (err) {
      setError(err.message); setBusy(false); setShake((n) => n + 1)
    }
  }
  const submit = (e) => {
    e.preventDefault()
    signIn(STATIC ? { role: username } : { username: username.trim(), password })
  }

  return (
    <div className="lg">
      <Hero />
      <main className="lg-side">
        <form className="lg-card" onSubmit={submit} aria-labelledby="lg-heading">
          <p className="lg-kicker">Welcome back</p>
          <h2 id="lg-heading">Sign in to your plant</h2>
          <p className="lg-note">JSW Steel Coated Products Ltd. · illustrative sample data, not actual company data</p>

          {STATIC ? (
            <div className="lg-roles" role="group" aria-label="Choose a demo role">
              {DEMO_ROLES.map(([id, name, desc]) => (
                <button key={id} type="button" className="lg-role" disabled={busy} onClick={() => signIn({ role: id })}>
                  <b>{name}</b><span>{desc}</span>
                </button>
              ))}
              <p className="lg-note">Online demo on illustrative sample data. No password needed, changes stay in this browser, and AI drafting is off.</p>
            </div>
          ) : (
            <>
              <div className="lg-accounts" role="radiogroup" aria-label="Sign in as">
                {ACCOUNTS.map((a) => (
                  <label key={a.username} className="lg-account" data-checked={username === a.username}>
                    <input type="radio" name="account" value={a.username} checked={username === a.username} onChange={() => { setUsername(a.username); setError('') }} />
                    <b>{a.label}</b>
                    <span>{a.desc}</span>
                    <small>{a.username}</small>
                  </label>
                ))}
              </div>
              <div className="lg-field">
                <input id="lg-pass" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder=" " value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
                <label htmlFor="lg-pass">Password</label>
                <button type="button" className="lg-eye" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
              </div>
              <button className="lg-submit" disabled={busy || !password}>
                {busy ? <><span className="lg-spin" aria-hidden="true" /> Signing in…</> : 'Sign in'}
              </button>
            </>
          )}

          {(error || offline) && <p key={shake} className={`lg-error${shake ? ' lg-shake' : ''}`} role="alert">{error || offline}</p>}
        </form>
      </main>
    </div>
  )
}

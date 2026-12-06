import { useEffect, useMemo, useState } from 'react'
import Brand from '../Brand.jsx'
import Dashboard from './Dashboard.jsx'
import DataInput from './DataInput.jsx'
import Approvals from './Approvals.jsx'
import Analytics from './Analytics.jsx'
import Esg from './Esg.jsx'
import Machines from './Machines.jsx'
import Lca from './Lca.jsx'
import { loadLca } from '../lca/loadLca.js'
import { NAV, PERIODS, SHIFTS, USERS } from './config.js'
import { buildData, emptyFilters, parseState } from './logic.js'
import { loadModel } from '../data/model.js'
import { api, useAudit } from '../audit/api.js'
import { compute } from '../audit/calc.js'
import ManualInput from '../audit/ManualInput.jsx'
import AuditDashboard from '../audit/AuditDashboard.jsx'
import Report from '../audit/Report.jsx'
import Login from '../audit/Login.jsx'
import { SAMPLE_NOTICE } from '../audit/sample.js'

const KEY = 'karbon-demo'
const AUDIT_PAGES = ['manual', 'audit', 'report']
const FILTERED = { analytics: Analytics, esg: Esg, machines: Machines }
const load = () => {
  try { return parseState(localStorage.getItem(KEY)) } catch { return parseState(null) }
}
const pageFromHash = () => location.hash.replace('#/', '') || 'manual'
// app/ sits one level below the site root, in dev and on GitHub Pages alike.
const DATA_URL = new URL('../data/', location.href)

export default function App() {
  const [saved, setSaved] = useState(load)
  const [page, setPage] = useState(pageFromHash)
  const [filters, setFilters] = useState(emptyFilters)
  const [model, setModel] = useState(null)
  const [lca, setLca] = useState(null)
  const [failure, setFailure] = useState('')
  const [menu, setMenu] = useState(false)
  const [session, setSession] = useState(undefined)
  const [offline, setOffline] = useState('')
  const role = session?.user?.role
  const shared = useAudit(role)
  const result = useMemo(() => (shared.audit ? compute(shared.audit) : null), [shared.audit])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved))
      setFailure('')
    } catch { setFailure('This browser could not save your changes; they will be lost on reload.') }
  }, [saved])
  const check = () => api('me').then((s) => { setSession(s); setOffline('') }, (e) => { setSession(null); setOffline(e.message) })
  useEffect(() => { check() }, [])
  useEffect(() => { loadModel(DATA_URL).then(setModel, (e) => setModel({ error: e.message })) }, [])
  useEffect(() => { if (model && !model.error) loadLca(DATA_URL, model).then(setLca, () => setLca({ error: true })) }, [model])

  const data = useMemo(() => (model && !model.error ? buildData(model, saved) : null), [model, saved])

  useEffect(() => {
    const onHash = () => { setPage(pageFromHash()); setMenu(false); scrollTo(0, 0) }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  if (session === undefined) return <p className="loading" role="status">Starting…</p>
  if (!role) return <Login offline={offline} onEnter={async () => { location.hash = '#/manual'; await check() }} />
  const signOut = async () => { await shared.flush(); await api('logout', {}).catch(() => {}); setSession({ user: null, ai: null }) }

  if (model?.error) return <p className="loading" role="alert">Could not load the data: {model.error}</p>
  if (!data || !result) return <p className="loading" role="status">{shared.status || 'Loading plant data…'}</p>

  const groups = NAV[role]
  const items = groups.flatMap(([, list]) => list)
  const [current, title] = items.find(([id]) => id === page) ?? items[0]
  const { pending } = data
  const user = { ...USERS[role], name: session.user.name }
  const View = FILTERED[current]
  const resolve = (id, how) => setSaved((s) => ({ ...s, resolved: { ...s.resolved, [id]: how } }))
  const addRows = (rows) => setSaved((s) => ({ ...s, added: [...data.imported, ...rows] }))
  const submit = (row) => setSaved((s) => ({ ...s, submitted: [...s.submitted,
    { id: `u${Date.now()}`, by: user.short, at: new Date().toLocaleString('sv-SE').slice(0, 16), row }] }))
  const options = {
    machine: ['Machine', [['', 'All machines'], ...model.machines.map((m) => [m.asset_id, m.name])]],
    shift: ['Shift', [['', 'All shifts'], ...SHIFTS]],
    job: ['Job', [['', 'All jobs'], ...[...new Set([...model.jobs.map((j) => j.job_id), ...data.imported.map((r) => r.job_id).filter(Boolean)])]
      .map((id) => [id, [id, model.jobs.find((j) => j.job_id === id)?.description].filter(Boolean).join(' · ')])]],
    period: ['Period', PERIODS.map((p) => [p, p])],
  }

  return (
    <div className="shell">
      <aside className={menu ? 'rail show' : 'rail'}>
        <Brand href="../" />
        <nav aria-label="Dashboard">
          {groups.map(([group, list]) => (
            <div key={group}>
              <p className="nav-label">{group}</p>
              {list.map(([id, label]) => (
                <a key={id} className="nav-item" href={`#/${id}`} aria-current={id === current ? 'page' : undefined} onClick={() => setMenu(false)}>
                  {label}
                  {id === 'approvals' && pending.length > 0 && <span className="badge">{pending.length}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="user">
            <span className="avatar" aria-hidden="true">{user.initials}</span>
            <div><b>{user.name}</b><small>{user.title}</small></div>
          </div>
          <button className="nav-item" onClick={() => setSaved((s) => ({ ...s, resolved: {}, added: [], submitted: [] }))}>Reset ledger demo data</button>
          <button className="nav-item" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <button className="menu-toggle" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
          <h1><small>{AUDIT_PAGES.includes(current) ? shared.audit.meta.client || 'New audit' : 'JSW Steel Coated Products Ltd. (ledger sample)'}</small>{title}</h1>
          {(current === 'dashboard' || View) && (
            <div className="filters">
              {Object.entries(options).map(([key, [label, list]]) => (
                <label key={key}>{label}
                  <select value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}>
                    {list.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}
          {AUDIT_PAGES.includes(current) && <span className="save" role="status">{shared.status}{shared.status.startsWith('Not saved') && <button className="link" onClick={shared.reload}>Reload</button>}</span>}
        </div>
        <main className="content">
          {failure && <p className="problem" role="alert">{failure}</p>}
          {!AUDIT_PAGES.includes(current) && <p className="sample-mark">{SAMPLE_NOTICE}</p>}
          {current === 'manual' && shared.audit.meta.sample && <p className="sample-mark">{SAMPLE_NOTICE}</p>}
          {current === 'manual'
            ? <ManualInput audit={shared.audit} result={result} update={shared.update} action={shared.action} role={role} />
            : current === 'audit'
            ? <AuditDashboard audit={shared.audit} result={result} />
            : current === 'report'
            ? <Report audit={shared.audit} result={result} role={role} ai={session.ai} action={shared.action} update={shared.update} flush={shared.flush} />
            : current === 'dashboard'
            ? <Dashboard data={data} model={model} filters={filters} role={role} resolve={resolve} />
            : current === 'input'
            ? <DataInput role={role} data={data} model={model} addRows={addRows} submit={submit} base={DATA_URL} />
            : current === 'approvals'
            ? <Approvals data={data} model={model} resolve={resolve} />
            : current === 'lca'
            ? (lca && !lca.error ? <Lca data={data} lca={lca} role={role} audit={shared.audit} update={shared.update} /> : <p className="loading" role="status">Loading product data…</p>)
            : View
            ? <View data={data} model={model} filters={filters} />
            : null}
        </main>
      </div>
    </div>
  )
}


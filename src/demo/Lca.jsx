import { useEffect, useMemo, useState } from 'react'
import { auditCsv, buildChain, computeBatch, fingerprint, fixes } from '../lca/engine.js'
import { GRID_EF, VERIFY, fmt, num } from '../audit/calc.js'
import { Calcs, Table } from '../audit/parts.jsx'
import { XYZ_LCA_NOTE, xyzData } from '../lca/xyz.js'
import { Rows, col, n } from '../audit/ManualInput.jsx'
import { RETURN_USES, SECOND_LIFE_CONDITIONS, SECOND_LIFE_STATUS, engineReturns, returnedAll, secondLifeAll } from '../lca/circularity.js'
import { Plot } from './charts.jsx'
import { month, n0, n1 } from './format.js'

const kg = (x) => (x === null ? '' : x >= 100 ? n0(x) : x.toFixed(x >= 10 ? 1 : 2))
const co2 = (x) => (x >= 10000 ? `${n1(x / 1000)} tCO₂e` : `${kg(x)} kgCO₂e`)
const STAGES = [['Materials', 'materials', '#2f7f9e'], ['Process energy', 'process', '#157a52'], ['Facility overhead', 'overhead', '#c0851a']] // overhead is its own line, never inside a stage
const SLICES = ['#2f7f9e', '#157a52', '#6b5b95', '#b4472e', '#c0851a', '#8a958f']
const KEY_LABEL = { machine_hours: 'Machine-hours', mass: 'Output mass', economic: 'Economic value' }
const EDITOR = [['input', 'Input material (t)'], ['output', 'Good output (t)'], ['scrap', 'Scrap / loss (t)'], ['kwh', 'Electricity (kWh)'], ['gas', 'Gas (SCM)'], ['water', 'Water (m³)']]
const BOUNDARY = { cradle: 'Cradle-to-gate', gate: 'Gate-to-gate' }

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

const chainCsv = (chain) => ['', `LIVE CHAIN (${BOUNDARY[chain.boundary]})`, 'stage,input_t,good_t,scrap_t,kwh,gas_scm,water_m3,kgco2e',
  ...chain.stages.map((s) => [`"${s.name}"`, ...[s.input, s.output, s.scrap, s.kwh, s.gas, s.water, s.kgco2e].map((v) => v.toFixed(2))].join(',')),
  `TOTAL,,,,,,,${chain.total.toFixed(2)}`].join('\n') + '\n'

const TABS = [['product', 'Product footprint'], ['flow', 'Material flow'], ['circular', 'Circularity']]
const outOfScope = (b) => `Out of scope (CN ${b.wo.product.cn_code} is not CBAM covered)`

export default function Lca({ data, lca: ledger, role, audit, update }) {
  const [tab, setTab] = useState('product')
  const [plant, setPlant] = useState(audit.meta.xyz ? 'xyz' : 'ledger')
  const xyz = useMemo(() => (plant === 'xyz' ? xyzData() : null), [plant])
  const lca = xyz?.lca ?? ledger // the plant being shown: ledger sample or XYZ Company
  const rows = xyz?.rows ?? data.rows
  const allocation = xyz ? 'mass' : undefined // XYZ overhead is shared by output mass
  const [product, setProduct] = useState('')
  const [selId, setSelId] = useState(null)
  const [boundary, setBoundary] = useState('cradle')
  const [autoChain, setAutoChain] = useState(true)
  // What-if values and simulated fixes belong to one batch and never change the ledger.
  const [work, setWork] = useState({ id: null, stage: null, edits: {}, fixes: [] })

  const returns = useMemo(() => engineReturns(audit.returns), [audit.returns])
  const batches = useMemo(() => {
    const orders = lca.orders.filter((w) => !product || w.product_id === product)
    return orders.map((wo) => {
      const result = computeBatch(wo, lca, rows, { returns, allocation })
      const without = result.parts.some((p) => p.returned) ? computeBatch(wo, lca, rows, { returns, apply: false, allocation }) : null
      return { result, without, base: buildChain(result, lca, {}) }
    }).sort((a, b) => b.result.wo.month.localeCompare(a.result.wo.month) || a.result.wo.product.name.localeCompare(b.result.wo.product.name))
  }, [lca, rows, allocation, product, returns])

  const entry = batches.find((b) => b.result.wo.wo_id === selId) ?? batches[0]
  const result = entry?.result
  const own = result && work.id === result.wo.wo_id ? work : { id: result?.wo.wo_id, stage: null, edits: {}, fixes: [] }
  const chain = useMemo(() => result && buildChain(result, lca, { edits: own.edits, autoChain, boundary }), [result, lca, own.edits, autoChain, boundary])
  if (!result) return <p className="note">No batches yet.</p>

  const open = (id) => { setSelId(id); setTab('flow') } // a batch picked in Product footprint opens in Material flow
  const shared = { lca, result, chain, entry, own, boundary, role, batches, returns, setWork, work, autoChain, setAutoChain, setBoundary }
  return (
    <>
      <section className="card flow-head">
        <div>
          <h2>Product LCA, Material Flow and Circularity</h2>
          <p className="muted">{xyz ? 'XYZ Company (sample, FY 2024-25)' : 'XYZ Company (ledger sample)'} · {result.wo.wo_id} · {month(result.wo.month)} · one unit = {n0(result.wo.product.unit_mass_kg)} kg (products.csv)</p>
        </div>
        <label className="inline">Plant
          <select value={plant} onChange={(e) => { setPlant(e.target.value); setProduct(''); setSelId(null) }}>
            <option value="ledger">Ledger sample plant</option>
            <option value="xyz">XYZ Company (sample)</option>
          </select>
        </label>
        <label className="inline">Product
          <select value={product} onChange={(e) => { setProduct(e.target.value); setSelId(null) }}>
            <option value="">All products</option>
            {Object.values(lca.prod).map((p) => <option key={p.product_id} value={p.product_id}>{p.name}</option>)}
          </select>
        </label>
        <span className="state approved">{role === 'auditor' ? 'Auditor' : 'Energy Manager'}</span>
        <a className="ghost" href="#/input">+ Add / Upload LCI</a>
      </section>
      {xyz && <p className="sample-mark">{XYZ_LCA_NOTE}</p>}
      <div className="toggle tabs" role="tablist" aria-label="LCA page">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === 'product' && <div role="tabpanel" aria-labelledby="tab-product"><ProductTab {...shared} open={open} /></div>}
      {tab === 'flow' && <div role="tabpanel" aria-labelledby="tab-flow"><FlowTab {...shared} annual={lca.orders.filter((w) => w.product_id === result.wo.product_id).reduce((a, w) => a + w.good_units, 0)} /></div>}
      {tab === 'circular' && <div role="tabpanel" aria-labelledby="tab-circular"><CircularTab audit={audit} update={update} /></div>}
    </>
  )
}

// A batch is "in" when its stages plus facility overhead equal the ledger total.
// Scope 3 (purchased materials, inbound freight, other) shown on its own: plant Scope 1 + 2 first, then the value-chain estimate.
function Scope3Parts({ result, lca }) {
  const s3 = result.parts.filter((p) => p.scope === 3)
  const group = (p) => (p.factor_id === 'freight_road' || p.factor_id === 'return_transport' ? 'Inbound freight' : p.stage === 'Materials' ? 'Purchased materials' : 'Other')
  const totals = {}
  for (const p of s3) totals[group(p)] = (totals[group(p)] ?? 0) + p.kgco2e
  const s12 = result.scope1 + result.scope2
  return (
    <section className="card stack scope3-box" data-testid="scope3-lca">
      <h2>Scope 3 (estimate, value chain) <span className="tag-dummy">DUMMY / estimate</span></h2>
      <p className="muted">Scope 1 + Scope 2 for this batch: {n1(s12 / 1000)} tCO₂e (plant). Scope 3 is shown separately below and is not added into that figure. Factors are placeholders until verified.</p>
      {s3.length === 0 ? <p className="muted">No Scope 3 contribution in this batch.</p> : (
        <Table head={['Part', 'Item', 'Quantity', 'Factor', 'Factor source', 'kgCO₂e']}
          rows={[...s3.map((p) => [group(p), p.label, `${n0(p.quantity)} ${p.unit}`, p.factor_id && lca.factor[p.factor_id] ? `${lca.factor[p.factor_id].kgco2e_per_unit} ${lca.factor[p.factor_id].unit ? 'kgCO₂e/' + lca.factor[p.factor_id].unit : ''}` : 'entered', lca.factor[p.factor_id]?.source || p.factor_version || 'entered', Math.round(p.kgco2e)]),
            ...Object.entries(totals).map(([k, v]) => [`Total: ${k}`, '', '', '', '', Math.round(v)])]} />
      )}
    </section>
  )
}

const ledgerGap = (chain, result) => Math.abs(chain.total - result.total)

function ProductTab({ lca, result, chain, entry, boundary, setBoundary, batches, returns, open }) {
  const hasReturns = returns.length > 0
  return (
    <>
      <p className="note"><b>Product footprint.</b> Calculated once in the engine from the approved ledger. Click a batch to open its stage-by-stage chain in Material flow. CBAM scope follows Regulation (EU) 2023/956 Annex I; steel goods count direct emissions and precursor steel.</p>
      <div className="lca">
        <section className="card lca-list">
          <div className="lca-head"><h2>Batches</h2>
            <div className="toggle" role="group" aria-label="System boundary">
              {Object.entries(BOUNDARY).map(([key, label]) => <button key={key} type="button" aria-pressed={boundary === key} onClick={() => setBoundary(key)}>{label}</button>)}
            </div>
          </div>
          <p className="muted">Footprints are in kgCO₂e per unit{hasReturns ? '; the two columns show each batch with and without returned material' : ''}.</p>
          <div className="scroll"><table className="queue batches">
            <thead><tr>{['Batch', 'Units', hasReturns ? 'With returns' : 'kgCO₂e / unit', ...(hasReturns ? ['Without returns'] : []), 'Balance', 'DQR', 'CBAM'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {batches.map(({ result: b, without, base }) => (
                <tr key={b.wo.wo_id} aria-selected={b === result} onClick={() => open(b.wo.wo_id)} tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(b.wo.wo_id))}>
                  <th scope="row">{b.wo.product.name}<small>{month(b.wo.month)} · CN {b.wo.product.cn_code}</small></th>
                  <td>{n0(b.wo.good_units)}</td>
                  <td><b>{n0(b.perUnit)}</b></td>
                  {hasReturns && <td>{without ? n0(without.perUnit) : ''}</td>}
                  <td>{base.balanced ? <span className="cov yes">balanced</span> : <span className="cov no">not balanced</span>}</td>
                  <td><span className={`dqr d${b.rating}`}>{b.rating}</span></td>
                  <td>{b.covered ? <span className="cov yes">in scope</span> : <span className="cov no">out of scope</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
        <Detail result={result} chain={chain} boundary={boundary} edits={{}} without={entry.without} lca={lca} />
      </div>
    </>
  )
}

function FlowTab({ lca, result, chain, entry, own, boundary, role, setWork, autoChain, setAutoChain, annual }) {
  const edited = Object.keys(own.edits).length > 0
  const stage = chain.stages.find((s) => s.id === own.stage) ?? chain.stages[1] ?? chain.stages[0]
  const options = fixes(result, chain, lca, annual)
  const chosen = options.filter((f) => own.fixes.includes(f.id))
  const saved = { perUnit: chosen.reduce((a, f) => a + f.perUnit, 0), lakh: chosen.reduce((a, f) => a + f.lakh, 0), investment: chosen.reduce((a, f) => a + f.investment, 0) }
  const change = (patch) => setWork({ ...own, ...patch })
  const type = (key, value) => change({ edits: { ...own.edits, [stage.id]: { ...own.edits[stage.id], [key]: value } } })
  const shown = (key) => own.edits[stage.id]?.[key] ?? Number(stage[key].toFixed(2))
  const gap = ledgerGap(chain, result)
  const matches = !edited && boundary === 'cradle' && gap < 1
  // What this badge checks: the chain (stages + facility overhead) must equal the ledger total for this batch, and mass in must equal good out plus scrap.
  const status = edited ? ['no', 'What-if values: not from the ledger'] : boundary === 'gate' ? ['no', 'Gate-to-gate view: ledger check applies to cradle-to-gate'] : !chain.balanced ? ['no', 'Mass imbalance'] : matches ? ['yes', 'Chain matches ledger'] : ['no', `Chain differs from ledger by ${n1(gap)} kgCO₂e`]
  const units = (chain.finished * 1000) / result.wo.product.unit_mass_kg
  const balanceGap = chain.rawIn - chain.finished - chain.scrap
  const without = entry.without ? buildChain(entry.without, lca, { boundary }) : null
  return (
    <>
      <p className="note"><b>Material flow.</b> Each stage’s good output becomes the next stage’s input. Numbers come from the same engine and batch as Product footprint.</p>
      <section className="card stack">
        <div className="lca-head">
          <h2>Material process flow (machine-to-machine chain)</h2>
          <span className="row">
            <span className="cov no">Functional unit: 1 unit of {result.wo.product.name.toLowerCase()} ({n0(result.wo.product.unit_mass_kg)} kg)</span>
            <div className="toggle" role="group" aria-label="Boundary for this batch">
              {Object.entries(BOUNDARY).map(([key, label]) => <button key={key} type="button" aria-pressed={boundary === key} onClick={() => setBoundary(key)}>{label}</button>)}
            </div>
            <label className="inline"><input type="checkbox" checked={autoChain} onChange={(e) => setAutoChain(e.target.checked)} /> Auto-chain stage inputs</label>
            <button type="button" className="ghost" onClick={() => setWork({ id: result.wo.wo_id, stage: own.stage, edits: {}, fixes: [] })}>Reset batch</button>
            <button className="ghost" onClick={() => download(`${result.wo.wo_id}-audit.csv`, auditCsv(result) + (edited || boundary === 'gate' ? chainCsv(chain) : ''))}>Export audit CSV</button>
            <span className={`cov ${status[0]}`} role="status" title="Checks that stages plus facility overhead equal the ledger batch total, and that material in equals good output plus scrap.">{status[1]}</span>
          </span>
        </div>
        <div className="scroll"><ol className="flow">
          {chain.stages.map((s, i) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.id === stage.id} onClick={() => change({ stage: s.id })}>
                <small>Stage {i}</small><b>{s.name}</b><em>{co2(s.kgco2e)}</em>
                <span>Input <i>{n1(s.input)} t</i></span><span>Good out <i>{n1(s.output)} t</i></span><span>Scrap / loss <i>{n1(s.scrap)} t</i></span>
                <small className="next">{i < chain.stages.length - 1 ? `→ Feeds next: ${n1(s.output)} t` : 'Finished goods'}</small>
              </button>
            </li>
          ))}
        </ol></div>
        <div className="overhead" data-testid="overhead">
          <h3>Facility overhead (shared by all stages)</h3>
          <p>{chain.overheadList.map((o) => `${o.name} ${co2(o.kgco2e)}`).join(' + ') || 'None'} = <b>{co2(chain.overhead)}</b></p>
          <p className="muted" data-testid="reconcile">Stages {co2(chain.stageTotal)} + facility overhead {co2(chain.overhead)} = batch total <b>{co2(chain.total)}</b>. Ledger total for this batch {co2(result.total)}.</p>
        </div>
        <div className="editor">
          <h3>Stage {stage.index}: {stage.name}</h3>
          <div className="fields">
            {EDITOR.filter(([key]) => !(stage.id === 'intake' && (key === 'scrap' || key === 'output'))).map(([key, label]) => {
              const locked = key === 'input' && stage.chained
              return <label key={key}>{label}{locked && ' · chained'}<input inputMode="decimal" readOnly={locked} value={locked ? Number(stage.input.toFixed(2)) : shown(key)} onChange={(e) => type(key, e.target.value)} /></label>
            })}
          </div>
          <p className="muted">Stage footprint {co2(stage.kgco2e)} = materials {co2(stage.materials)} + process energy {co2(stage.process)}.
            Process energy = {n0(stage.kwh)} kWh × {lca.factor.electricity.kgco2e_per_unit} + {n0(stage.gas)} SCM × {lca.factor.rlng.kgco2e_per_unit}. Unaccounted mass = input − good output − scrap = {n1(Math.abs(stage.unaccounted) < 0.05 ? 0 : stage.unaccounted)} t.</p>
        </div>
      </section>

      <div className="stats">
        <div className="card stat"><p className="muted">{BOUNDARY[boundary]} per unit (live chain)</p><p className="value"><span data-testid="per-unit">{chain.perUnit === null ? '' : chain.perUnit.toFixed(2)}</span> <small>kgCO₂e/unit</small></p><p className="muted">Ledger value {kg(result.perUnit)}</p></div>
        <div className="card stat"><p className="muted">Batch total (stages + overhead)</p><p className="value">{n1(chain.total / 1000)} <small>tCO₂e</small></p><p className="muted">{n0(units)} units · {n0(chain.finished)} t good · {n0(chain.scrap)} t scrap</p></div>
        {without && <div className="card stat" data-testid="with-without"><p className="muted">With returns / without returns</p><p className="value">{kg(chain.perUnit)} <small>vs {kg(without.perUnit)} kgCO₂e/unit</small></p><p className="muted">Returned material cuts {kg(without.perUnit - chain.perUnit)} kgCO₂e per unit</p></div>}
      </div>

      <Scope3Parts result={result} lca={lca} />

      <section className="card stack">
        <div className="lca-head"><h2>Material input against finished product and scrap</h2><span className={`cov ${chain.balanced && Math.abs(balanceGap) < 0.5 ? 'yes' : 'no'}`} data-testid="balance">{chain.balanced && Math.abs(balanceGap) < 0.5 ? 'Mass balanced' : `Warning: mass not balanced (${n1(Math.abs(balanceGap) > 0.5 ? balanceGap : chain.unaccounted)} t)`}</span></div>
        <MassChart chain={chain} />
        <div className="cross">
          {[['Total raw material in', chain.rawIn], ['Passed between lines (work in progress)', chain.transfer], ['Finished good output', chain.finished], ['Total scrap and waste', chain.scrap]].map(([label, v]) => <div key={label}><p className="muted">{label}</p><p>{n0(v)} t</p></div>)}
        </div>
        <p className="muted">Mass balance: raw material in {n1(chain.rawIn)} t = good output {n1(chain.finished)} t + scrap {n1(chain.scrap)} t (difference {n1(Math.abs(balanceGap) < 0.05 ? 0 : balanceGap)} t). Passed between lines = good output of every line that feeds another line.</p>
      </section>

      <section className="card stack">
        <div className="lca-head"><h2>LCA and ENCON recommendations: interactive simulator</h2><span className="cov no">Standard default assumptions: verify with site data</span></div>
        <ul className="fixes">
          {options.map((f) => {
            const on = own.fixes.includes(f.id)
            return (
              <li key={f.id}>
                <div><b>{f.title}</b><small>{f.finding}. {f.formula}. Investment Rs {f.investment} lakh (assumed).</small></div>
                <span>−{kg(f.perUnit)} kgCO₂e/unit</span><span>Rs {n1(f.lakh)} lakh/yr</span><span>{f.payback === null ? '' : `${n1(f.payback)} months`}</span>
                <button type="button" className={on ? 'btn' : 'ghost'} aria-pressed={on} onClick={() => change({ fixes: on ? own.fixes.filter((x) => x !== f.id) : [...own.fixes, f.id] })}>{on ? 'Simulating' : 'Simulate fix'}</button>
              </li>
            )
          })}
        </ul>
        <p><b>Simulated total:</b> −{kg(saved.perUnit)} kgCO₂e/unit, giving {kg(chain.perUnit === null ? null : chain.perUnit - saved.perUnit)} kgCO₂e/unit · Rs {n1(saved.lakh)} lakh/yr · investment Rs {n1(saved.investment)} lakh · payback {saved.lakh ? `${n1((saved.investment / saved.lakh) * 12)} months` : 'select a fix'}</p>
      </section>
    </>
  )
}

const MOTOR_LINK = (a, name) => (a.encon ?? []).some((m) => m.status === 'accepted' && [m.equipment, m.title].some((t) => t && name && (t.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(t.toLowerCase()))))
const LIFE = [col('name', 'Machine'), n('rated', 'Rated kW'), n('age', 'Age (years)'), col('condition', 'Condition', 'select', SECOND_LIFE_CONDITIONS), col('status', 'Status', 'select', SECOND_LIFE_STATUS), n('oldEff', 'Old efficiency %'), n('newEff', 'New efficiency %'), col('duty', 'Proposed second-life duty'), n('hours', 'Running hours per year'), n('load', 'Load %'), n('embodied', 'Embodied carbon (kg CO₂e)'), col('embodiedSource', 'Embodied carbon source'), n('resale', 'Resale value (Rs, optional)'), n('scrapValue', 'Scrap value (Rs, optional)'), col('refrigerant', 'Refrigerant?', 'select', ['No', 'Yes'])]
const RETURNS = [col('material', 'Material'), n('total', 'Total input (t)'), n('returned', 'Returned used as input (t)'), col('from', 'Returned from'), col('use', 'How it is used', 'select', RETURN_USES), n('virginEf', 'Virgin factor (t CO₂e/t)'), col('virginSource', 'Virgin factor source'), n('returnedEf', 'Returned-material factor (t CO₂e/t)'), col('returnedSource', 'Returned-material factor source'), n('tkm', 'Return transport (t-km)'), n('transportEf', 'Transport factor (kg CO₂e/t-km)'), col('evidence', 'Evidence reference')]

function CircularTab({ audit, update }) {
  const fy = audit.meta.fy
  const [message, setMessage] = useState('')
  const second = secondLifeAll(audit.secondLife, fy)
  const back = returnedAll(audit.returns)
  const [gridEf, gridSource] = GRID_EF[fy] ?? [null, null]
  const addMotors = () => {
    const have = new Set(audit.secondLife.map((m) => m.name.toLowerCase()))
    const fresh = audit.motors.filter((m) => m.name && !have.has(m.name.toLowerCase()))
    update((a) => {
      for (const m of fresh) {
        const load = num(m.rated) > 0 && num(m.active) !== null ? String(Math.round((num(m.active) / num(m.rated)) * 100)) : ''
        a.secondLife.push({ name: m.name, rated: m.rated, age: '', condition: 'Good', status: MOTOR_LINK(a, m.name) ? 'Being replaced' : 'Under-used', oldEff: m.efficiency, newEff: '', duty: '', hours: '', load, embodied: '', embodiedSource: '', resale: '', scrapValue: '', refrigerant: 'No' })
      }
    })
    setMessage(fresh.length ? `Added ${fresh.length} motor${fresh.length === 1 ? '' : 's'} from the audit. Fill in the blank cells.` : 'Every audit motor is already in the table.')
  }
  const cell = (c) => (c.value === null ? <span className="flag">{VERIFY}</span> : fmt(c.value, c.dp))
  return (
    <>
      <p className="note"><b>Circularity.</b> What to do with old machines, and how much carbon returned material saves. Every number is calculated in code from the values you type; nothing here comes from AI. Grid factor for {fy}: {gridEf ?? 'none'} kg CO₂e/kWh ({gridSource ?? 'choose a financial year in the audit'}).</p>
      <div className="row"><button type="button" className="btn" onClick={addMotors}>Add motors from audit</button><span className="status" role="status">{message}</span></div>
      <Rows title="Machine second life" hint="Machines being replaced, under-used or spare. Embodied carbon and its source must be typed; blank cells are flagged and the machine waits for data."
        columns={LIFE} rows={audit.secondLife} change={(fn) => update((a) => fn(a.secondLife))}
        computed={[
          ['Recommendation', (_, i) => second.list[i].recommendation || <span className="flag">{VERIFY}</span>],
          ['Rule used', (_, i) => second.list[i].rule],
          ['Extra kWh/yr', (_, i) => cell(second.list[i].extraKwh)],
          ['Extra tCO₂e/yr', (_, i) => cell(second.list[i].extraCo2)],
          ['Carbon avoided (tCO₂e)', (_, i) => cell(second.list[i].avoided)],
          ['Break-even hours/yr', (_, i) => cell(second.list[i].breakEven)],
        ]} />
      <p className="muted" data-testid="second-total">Total if all kept running: {fmt(second.extraKwh, 1)} kWh/yr · {fmt(second.extraCo2, 3)} tCO₂e/yr · carbon avoided {fmt(second.avoided, 3)} tCO₂e. Carbon avoided = embodied carbon of a new machine not made − extra CO₂ of running the old one for a year.</p>
      <Calcs items={second.list.flatMap((x) => [x.outputKw, x.extraKwh, x.extraCo2, x.breakEven, x.avoided])} />

      <Rows title="Returned material" hint="Material that comes back and is used as input. A row is not counted, and shows a red warning, if returned is more than total input or the evidence reference is empty. Factors are typed by you with their source; a blank factor is never treated as zero."
        columns={RETURNS} rows={audit.returns} change={(fn) => update((a) => fn(a.returns))}
        extra={(_, i) => <span className={back[i].counts ? 'cov yes' : back[i].warnings.length ? 'problem' : 'muted'}>{back[i].counts ? 'Counted' : back[i].warnings.length ? back[i].warnings.join('; ') : back[i].note}</span>}
        computed={[
          ['Virgin (t)', (_, i) => cell(back[i].virgin)],
          ['Emissions (tCO₂e)', (_, i) => cell(back[i].emissions)],
          ['All-virgin (tCO₂e)', (_, i) => cell(back[i].allVirgin)],
          ['Avoided (tCO₂e)', (_, i) => cell(back[i].avoided)],
          ['Recycled content %', (_, i) => cell(back[i].content)],
        ]} />
      <Calcs items={back.filter((x) => x.counts).flatMap((x) => [x.virgin, x.emissions, x.allVirgin, x.avoided, x.content])} />
      <p className="muted">Counted rows feed the product footprint on the other two tabs: that material is split into virgin and returned, and each batch is shown with and without returns.</p>
    </>
  )
}

function MassChart({ chain }) {
  const key = JSON.stringify(chain.stages.map((s) => [s.index, s.input, s.output, s.scrap, s.kgco2e]))
  const config = useMemo(() => {
    const rows = JSON.parse(key)
    const bar = (label, i, color) => ({ type: 'bar', label, data: rows.map((r) => Number(r[i].toFixed(1))), backgroundColor: color, yAxisID: 't' })
    return { type: 'bar', data: { labels: rows.map((r) => `Stage ${r[0]}`), datasets: [
      bar('Stage input (t)', 1, '#8fb9c9'), bar('Good output (t)', 2, '#157a52'), bar('Scrap / loss (t)', 3, '#b4472e'),
      { type: 'line', label: 'Stage footprint (tCO₂e)', data: rows.map((r) => Number((r[4] / 1000).toFixed(1))), borderColor: '#c0851a', backgroundColor: '#c0851a', yAxisID: 'c' },
    ] }, options: { scales: { t: { beginAtZero: true, title: { display: true, text: 't' } }, c: { beginAtZero: true, position: 'right', grid: { display: false }, title: { display: true, text: 'tCO₂e' } } } } }
  }, [key])
  return <Plot config={config} tall label={`Material and footprint by stage: ${chain.stages.map((s) => `stage ${s.index} input ${n0(s.input)} t, output ${n0(s.output)} t`).join('; ')}`} />
}

function ShareChart({ chain }) {
  const key = JSON.stringify([...chain.stages.filter((s) => s.kgco2e > 0).map((s) => [`Stage ${s.index}`, Number((s.kgco2e / 1000).toFixed(2))]), ...(chain.overhead > 0 ? [['Facility overhead', Number((chain.overhead / 1000).toFixed(2))]] : [])])
  const config = useMemo(() => {
    const rows = JSON.parse(key)
    return { type: 'doughnut', data: { labels: rows.map((r) => r[0]), datasets: [{ data: rows.map((r) => r[1]), backgroundColor: SLICES, borderWidth: 0 }] }, options: { cutout: '60%' } }
  }, [key])
  return <Plot config={config} label={`Stage emission share in tCO₂e: ${JSON.parse(key).map((r) => r.join(' ')).join(', ')}`} />
}

function Detail({ result, chain, boundary, edits, without, lca }) {
  const [hash, setHash] = useState('')
  const record = JSON.stringify(boundary === 'cradle' && !Object.keys(edits).length ? result.lineage : { ...result.lineage, boundary, edits })
  useEffect(() => { let ok = true; setHash(''); fingerprint(JSON.parse(record)).then((h) => ok && setHash(h)); return () => { ok = false } }, [record])
  const stages = STAGES.map(([name, key, color]) => ({ name, color, value: chain[key] })).filter((s) => s.value > 0)
  const pct = (x) => (chain.total ? (x / chain.total) * 100 : 0)
  const spread = Math.max(...Object.values(chain.perUnitUnder)) - Math.min(...Object.values(chain.perUnitUnder))
  const spreadPct = chain.perUnit ? (spread / chain.perUnit) * 100 : 0

  return (
    <section className="card lca-detail" aria-live="polite">
      <div className="lca-head">
        <div><h2>{result.wo.product.name}<small> {result.wo.wo_id} · {result.wo.product.cn_code} · {month(result.wo.month)}</small></h2></div>
      </div>
      <div className="headline">
        <div><p className="muted">{BOUNDARY[boundary]}</p><p className="value"><span data-testid="per-unit">{kg(chain.perUnit)}</span> <small>kgCO₂e per unit</small></p>{without && <p className="muted" data-testid="with-without">With returns {kg(result.perUnit)} · without returns {kg(without.perUnit)}</p>}</div>
        <div><p className="muted">CBAM embedded (direct only)</p><p className="value">{result.covered ? <>{kg(chain.cbamPerUnit)} <small>kgCO₂e per unit</small></> : <span className="out-note" data-testid="cbam">{outOfScope(result)}</span>}</p></div>
        <div><p className="muted">Batch total · {n0(chain.finished)} t good</p><p className="value">{n1(chain.total / 1000)} <small>tCO₂e</small></p></div>
      </div>

      <h3>Stage breakdown</h3>
      <div className="stage-bar" role="img" aria-label={`Stages: ${stages.map((s) => `${s.name} ${pct(s.value).toFixed(1)}%`).join(', ')}`}>
        {stages.map((s) => <i key={s.name} style={{ width: `${pct(s.value)}%`, background: s.color }} title={`${s.name} ${pct(s.value).toFixed(1)}%`} />)}
      </div>
      <ul className="legend">{stages.map((s) => <li key={s.name}><i style={{ background: s.color }} />{s.name} · {co2(s.value)} · {pct(s.value).toFixed(1)}%</li>)}</ul>

      <h3>Stage emission share</h3>
      <ShareChart chain={chain} />

      <h3>Allocation cross-check</h3>
      <p className="muted">Per-tonne footprint if facility overhead were shared by each key. A wide spread means the allocation choice matters.</p>
      <div className="cross">
        {Object.entries(chain.perUnitUnder).map(([key, v]) => (
          <div key={key} className={key === result.lineage.allocation ? 'picked' : ''}><p className="muted">{KEY_LABEL[key]}{key === result.lineage.allocation && ' · used'}</p><p>{kg(v)}</p></div>
        ))}
        <div><p className="muted">Spread</p><p className={spreadPct > 15 ? 'warn-text' : ''}>{spreadPct.toFixed(1)}%</p></div>
      </div>

      <h3>Lineage and LCA scope <span className={`dqr d${result.rating}`}>Data quality {result.rating}</span></h3>
      <dl className="lin">
        <dt>Functional unit</dt><dd>1 unit of good {result.wo.product.name.toLowerCase()} ({n0(result.wo.product.unit_mass_kg)} kg)</dd>
        <dt>Boundary</dt><dd>{boundary === 'cradle' ? 'Cradle-to-gate: materials, inbound freight, process energy, facility overhead' : 'Gate-to-gate: process energy and facility overhead'}</dd>
        <dt>Allocation</dt><dd>Facility overhead shared between batches by machine-hours; shown as its own line, not inside a stage</dd>
        <dt>Transport and scrap</dt><dd>Inbound freight in intake; scrap raises raw material per good tonne; no recycling credit except returned material entered on the Circularity tab; dispatch transport outside the gate</dd>
        <dt>Emission factors</dt><dd>{result.lineage.factors.join(', ')}</dd>
        <dt>Readings used</dt><dd>{result.lineage.reading_refs.length} tagged readings</dd>
        <dt>Fingerprint (SHA-256)</dt><dd className="hash">{hash ? <span data-testid="hash">{hash}</span> : 'computing…'}</dd>
      </dl>
      <p className="muted">Material factors and water use are standard defaults to verify with supplier data. Figures are illustrative, not an ISO 14067 verified result.</p>
    </section>
  )
}

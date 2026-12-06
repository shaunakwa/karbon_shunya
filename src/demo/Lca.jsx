import { useEffect, useMemo, useState } from 'react'
import { auditCsv, buildChain, computeBatch, fingerprint, fixes } from '../lca/engine.js'
import { Plot } from './charts.jsx'
import { month, n0, n1 } from './format.js'

const kg = (x) => (x === null ? '' : x >= 100 ? n0(x) : x.toFixed(x >= 10 ? 1 : 2))
const co2 = (x) => (x >= 10000 ? `${n1(x / 1000)} tCO₂e` : `${kg(x)} kgCO₂e`)
const STAGES = [['Materials', 'materials', '#2f7f9e'], ['Process energy', 'process', '#157a52'], ['Facility overhead', 'overhead', '#c0851a']]
const SLICES = ['#2f7f9e', '#157a52', '#6b5b95', '#b4472e', '#c0851a', '#8a958f']
const KEY_LABEL = { machine_hours: 'Machine-hours', mass: 'Output mass', economic: 'Economic value' }
const EDITOR = [['input', 'Input material (t)'], ['output', 'Good output (t)'], ['scrap', 'Scrap / loss (t)'], ['kwh', 'Electricity (kWh)'], ['gas', 'Fuel / gas (MMBTU)'], ['water', 'Water (m³)']]
const BOUNDARY = { cradle: 'Cradle-to-gate', gate: 'Gate-to-gate' }

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

const chainCsv = (chain) => ['', `LIVE CHAIN (${BOUNDARY[chain.boundary]})`, 'stage,input_t,good_t,scrap_t,kwh,gas_mmbtu,water_m3,kgco2e',
  ...chain.stages.map((s) => [`"${s.name}"`, ...[s.input, s.output, s.scrap, s.kwh, s.gas, s.water, s.kgco2e].map((v) => v.toFixed(2))].join(',')),
  `TOTAL,,,,,,,${chain.total.toFixed(2)}`].join('\n') + '\n'

export default function Lca({ data, lca, role }) {
  const [product, setProduct] = useState('')
  const [selId, setSelId] = useState(null)
  const [boundary, setBoundary] = useState('cradle')
  const [autoChain, setAutoChain] = useState(true)
  // What-if values and simulated fixes belong to one batch and never change the ledger.
  const [work, setWork] = useState({ id: null, stage: null, edits: {}, fixes: [] })

  const batches = useMemo(() => {
    const orders = lca.orders.filter((w) => !product || w.product_id === product)
    return orders.map((wo) => computeBatch(wo, lca, data.rows)).sort((a, b) => b.wo.month.localeCompare(a.wo.month) || a.wo.product.name.localeCompare(b.wo.product.name))
  }, [lca, data, product])

  const result = batches.find((b) => b.wo.wo_id === selId) ?? batches[0]
  const own = result && work.id === result.wo.wo_id ? work : { id: result?.wo.wo_id, stage: null, edits: {}, fixes: [] }
  const chain = useMemo(() => result && buildChain(result, lca, { edits: own.edits, autoChain, boundary }), [result, lca, own.edits, autoChain, boundary])
  if (!result) return <p className="note">No batches yet.</p>

  const edited = Object.keys(own.edits).length > 0
  const stage = chain.stages.find((s) => s.id === own.stage) ?? chain.stages[1] ?? chain.stages[0]
  const baseline = boundary === 'cradle' ? result.perUnit : buildChain(result, lca, { boundary }).perUnit
  const annual = lca.orders.filter((w) => w.product_id === result.wo.product_id).reduce((a, w) => a + w.good_units, 0)
  const options = fixes(result, chain, lca, annual)
  const chosen = options.filter((f) => own.fixes.includes(f.id))
  const saved = { perUnit: chosen.reduce((a, f) => a + f.perUnit, 0), lakh: chosen.reduce((a, f) => a + f.lakh, 0), investment: chosen.reduce((a, f) => a + f.investment, 0) }
  const change = (patch) => setWork({ ...own, ...patch })
  const type = (key, value) => change({ edits: { ...own.edits, [stage.id]: { ...own.edits[stage.id], [key]: value } } })
  const shown = (key) => own.edits[stage.id]?.[key] ?? Number(stage[key].toFixed(2))
  const pick = (id) => { setSelId(id) }
  const status = !chain.balanced ? ['no', 'Mass imbalance'] : edited ? ['no', 'What-if values: not ledger verified'] : ['yes', 'Ledger verified']

  return (
    <>
      <section className="card flow-head">
        <div>
          <h2>Product LCA and Material Flow</h2>
          <p className="muted">JSW Steel Coated Products Ltd. · {result.wo.wo_id} · {month(result.wo.month)}</p>
        </div>
        <label className="inline">Product
          <select value={product} onChange={(e) => { setProduct(e.target.value); setSelId(null) }}>
            <option value="">All products</option>
            {Object.values(lca.prod).map((p) => <option key={p.product_id} value={p.product_id}>{p.name}</option>)}
          </select>
        </label>
        <div className="toggle" role="group" aria-label="System boundary">
          {Object.entries(BOUNDARY).map(([key, label]) => <button key={key} type="button" aria-pressed={boundary === key} onClick={() => setBoundary(key)}>{label}</button>)}
        </div>
        <span className="state approved">{role === 'auditor' ? 'Auditor' : 'Energy Manager'}</span>
        <a className="ghost" href="#/input">+ Add / Upload LCI</a>
        <button className="ghost" onClick={() => download(`${result.wo.wo_id}-audit.csv`, auditCsv(result) + (edited || boundary === 'gate' ? chainCsv(chain) : ''))}>Export audit CSV</button>
        <span className={`cov ${status[0]}`} role="status">{status[1]}</span>
      </section>
      <p className="note"><b>Process-flow-driven LCA.</b> Each stage’s good output becomes the next stage’s input. CBAM scope follows Regulation (EU) 2023/956 Annex I; steel goods count direct emissions and precursor steel.</p>

      <section className="card stack">
        <div className="lca-head">
          <h2>Material process flow (machine-to-machine chain)</h2>
          <span className="row">
            <span className="cov yes">Output → next input drives LCA</span>
            <span className="cov no">Functional unit: 1 t of {result.wo.product.name.toLowerCase()}</span>
            <label className="inline"><input type="checkbox" checked={autoChain} onChange={(e) => setAutoChain(e.target.checked)} /> Auto-chain stage inputs</label>
            <button type="button" className="ghost" onClick={() => setWork({ id: result.wo.wo_id, stage: own.stage, edits: {}, fixes: [] })}>Reset batch</button>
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
        <div className="editor">
          <h3>Stage {stage.index}: {stage.name}</h3>
          <div className="fields">
            {EDITOR.filter(([key]) => !(stage.id === 'intake' && (key === 'scrap' || key === 'output'))).map(([key, label]) => {
              const locked = key === 'input' && stage.chained
              return <label key={key}>{label}{locked && ' · chained'}<input inputMode="decimal" readOnly={locked} value={locked ? Number(stage.input.toFixed(2)) : shown(key)} onChange={(e) => type(key, e.target.value)} /></label>
            })}
          </div>
          <p className="muted">Stage footprint {co2(stage.kgco2e)} = materials {co2(stage.materials)} + process energy {co2(stage.process)} + facility overhead {co2(stage.overhead)}.
            Process energy = {n0(stage.kwh)} kWh × {lca.factor.electricity.kgco2e_per_unit} + {n0(stage.gas)} MMBTU × {lca.factor.rlng.kgco2e_per_unit}. Unaccounted mass = input − good output − scrap = {n1(Math.abs(stage.unaccounted) < 0.05 ? 0 : stage.unaccounted)} t.</p>
        </div>
      </section>

      <div className="stats">
        <div className="card stat"><p className="muted">{BOUNDARY[boundary]} per unit (live chain)</p><p className="value"><span data-testid="per-unit">{chain.perUnit === null ? '' : chain.perUnit.toFixed(2)}</span> <small>kgCO₂e/t</small></p><p className="muted">Ledger baseline {kg(baseline)}</p></div>
        <div className="card stat"><p className="muted">CBAM embedded (direct only)</p><p className="value">{result.covered ? <>{kg(chain.cbamPerUnit)} <small>kgCO₂e/t</small></> : <span className="out-note">Not in CBAM scope</span>}</p><p className="muted">CN {result.wo.product.cn_code}</p></div>
        <div className="card stat"><p className="muted">Batch total</p><p className="value">{n1(chain.total / 1000)} <small>tCO₂e</small></p><p className="muted">{n0(chain.finished)} t good · {n0(chain.scrap)} t scrap · {chain.rawIn ? n1((chain.scrap / chain.rawIn) * 100) : ''} %</p></div>
        <div className="card stat"><p className="muted">Carbon intensity (ISO 14067 basis)</p><p className="value">{chain.perUnit === null ? '' : (chain.perUnit / 1000).toFixed(3)} <small>tCO₂e/MT</small></p><p className="muted">per unit / 1,000</p></div>
      </div>

      <section className="card stack">
        <div className="lca-head"><h2>Material input against finished product and scrap</h2><span className={`cov ${chain.balanced ? 'yes' : 'no'}`}>{chain.balanced ? 'Mass balanced' : `Mass imbalance ${n1(chain.unaccounted)} t`}</span></div>
        <MassChart chain={chain} />
        <div className="cross">
          {[['Total raw material in', chain.rawIn], ['Mid-chain WIP transfer', chain.transfer], ['Finished good output', chain.finished], ['Total scrap and waste', chain.scrap]].map(([label, v]) => <div key={label}><p className="muted">{label}</p><p>{n0(v)} t</p></div>)}
        </div>
      </section>

      <div className="lca">
        <section className="card lca-list">
          <div className="lca-head"><h2>Batches</h2></div>
          <div className="scroll"><table className="queue batches">
            <thead><tr>{['Batch', 'Month', 'Tonnes', 'kgCO₂e/t', 'DQR', 'CBAM'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.wo.wo_id} aria-selected={b === result} onClick={() => pick(b.wo.wo_id)} tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(b.wo.wo_id))}>
                  <th scope="row">{b.wo.product.name}<small>{b.wo.product.cn_code}</small></th>
                  <td>{month(b.wo.month)}</td>
                  <td>{n0(b.wo.good_units)}</td>
                  <td><b>{n0(b.perUnit)}</b></td>
                  <td><span className={`dqr d${b.rating}`}>{b.rating}</span></td>
                  <td>{b.covered ? <span className="cov yes">in scope</span> : <span className="cov no">out</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
        <Detail result={result} chain={chain} boundary={boundary} edits={own.edits} />
      </div>

      <section className="card stack">
        <div className="lca-head"><h2>LCA and ENCON recommendations: interactive simulator</h2><span className="cov no">Standard default assumptions: verify with site data</span></div>
        <ul className="fixes">
          {options.map((f) => {
            const on = own.fixes.includes(f.id)
            return (
              <li key={f.id}>
                <div><b>{f.title}</b><small>{f.finding}. {f.formula}. Investment Rs {f.investment} lakh (assumed).</small></div>
                <span>−{kg(f.perUnit)} kgCO₂e/t</span><span>Rs {n1(f.lakh)} lakh/yr</span><span>{f.payback === null ? '' : `${n1(f.payback)} months`}</span>
                <button type="button" className={on ? 'btn' : 'ghost'} aria-pressed={on} onClick={() => change({ fixes: on ? own.fixes.filter((x) => x !== f.id) : [...own.fixes, f.id] })}>{on ? 'Simulating' : 'Simulate fix'}</button>
              </li>
            )
          })}
        </ul>
        <p><b>Simulated total:</b> −{kg(saved.perUnit)} kgCO₂e/t, giving {kg(chain.perUnit === null ? null : chain.perUnit - saved.perUnit)} kgCO₂e/t · Rs {n1(saved.lakh)} lakh/yr · investment Rs {n1(saved.investment)} lakh · payback {saved.lakh ? `${n1((saved.investment / saved.lakh) * 12)} months` : 'select a fix'}</p>
      </section>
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
  const key = JSON.stringify(chain.stages.filter((s) => s.kgco2e > 0).map((s) => [`Stage ${s.index}`, Number((s.kgco2e / 1000).toFixed(2))]))
  const config = useMemo(() => {
    const rows = JSON.parse(key)
    return { type: 'doughnut', data: { labels: rows.map((r) => r[0]), datasets: [{ data: rows.map((r) => r[1]), backgroundColor: SLICES, borderWidth: 0 }] }, options: { cutout: '60%' } }
  }, [key])
  return <Plot config={config} label={`Stage emission share in tCO₂e: ${JSON.parse(key).map((r) => r.join(' ')).join(', ')}`} />
}

function Detail({ result, chain, boundary, edits }) {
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
        <div><p className="muted">{BOUNDARY[boundary]}</p><p className="value">{kg(chain.perUnit)} <small>kgCO₂e/t</small></p></div>
        <div><p className="muted">CBAM embedded (direct only)</p><p className="value">{result.covered ? <>{kg(chain.cbamPerUnit)} <small>kgCO₂e/t</small></> : <span className="out-note">Not in CBAM scope</span>}</p></div>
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
        <dt>Functional unit</dt><dd>1 t of good {result.wo.product.name.toLowerCase()}</dd>
        <dt>Boundary</dt><dd>{boundary === 'cradle' ? 'Cradle-to-gate: materials, inbound freight, process energy, facility overhead' : 'Gate-to-gate: process energy and facility overhead'}</dd>
        <dt>Allocation</dt><dd>Facility overhead by machine-hours, then to stages by planned input mass</dd>
        <dt>Transport and scrap</dt><dd>Inbound freight in intake; scrap raises raw material per good tonne; no recycling credit; dispatch transport outside the gate</dd>
        <dt>Emission factors</dt><dd>{result.lineage.factors.join(', ')}</dd>
        <dt>Readings used</dt><dd>{result.lineage.reading_refs.length} tagged readings</dd>
        <dt>Fingerprint (SHA-256)</dt><dd className="hash">{hash ? <span data-testid="hash">{hash}</span> : 'computing…'}</dd>
      </dl>
      <p className="muted">Material factors and water use are standard defaults to verify with supplier data. Figures are illustrative, not an ISO 14067 verified result.</p>
    </section>
  )
}

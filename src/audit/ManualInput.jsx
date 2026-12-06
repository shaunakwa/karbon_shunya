import { useEffect, useRef, useState } from 'react'
import { parseCsv } from '../data/parse.js'
import { VERIFY, fmt, motorWorked, num } from './calc.js'
import { BLANK, FACTOR_STATUS, LIFE_STAGES, NINE_R, SCOPE3_CATEGORIES } from './sample.js'
import { Calcs, Table } from './parts.jsx'
import { DUMMY_VALUES, XYZ_NOTICE } from './sample_xyz.js'

export const col = (key, label, type = 'text', options, aliases = []) => ({ key, label, type, options, aliases })
export const n = (key, label) => col(key, label, 'number')
const PROCESS = [col('name', 'Process / machine'), col('auxiliary', 'Auxiliary?', 'select', ['No', 'Yes']), col('description', 'Notes'), col('input', 'Input material'), n('inputQty', 'Input (MT)'), col('output', 'Output / intermediate'), n('outputQty', 'Output (MT)'), n('waste', 'Waste / scrap (MT)'), col('utility', 'Utility (electricity, gas, steam, air, water)', 'text', undefined, ['energy', 'Energy streams'])]
const SOURCE = [col('name', 'Energy source'), col('category', 'Type', 'select', ['grid', 'captive', 'renewable', 'solid', 'liquid', 'gas']), col('unit', 'Unit'), n('qty', 'Annual qty (blank = monthly total)'), n('gcv', 'GCV (kcal/unit)'), n('ef', 'EF (kg CO2e/unit)'), col('efSource', 'EF source'), n('rate', 'Cost (Rs/unit)'), n('qtyPower', 'Qty for power'), n('qtyProcess', 'Qty for process heat'), n('qtyRaw', 'Qty as raw material'), col('monthKey', 'Monthly column', 'select', ['', 'kwh', 'gas', 'diesel', 'lpg', 'fo', 'coal']), col('status', 'Factor status', 'select', FACTOR_STATUS)]
const MACHINE = [col('name', 'Machine'), col('line', 'Line'), n('kwh', 'Electricity (kWh/yr)'), n('gas', 'Gas (SCM/yr)')]
const MOTOR = [col('name', 'Motor ID / name'), n('rated', 'Rated (kW)'), n('active', 'Active (kW)'), n('efficiency', 'Motor efficiency % (nameplate)')]
const READING = [col('time', 'Time', 'time'), n('current', 'Current (A)'), n('kw', 'kW'), n('pf', 'PF'), n('vthd', 'V THD %'), n('ithd', 'I THD %'), n('voltage', 'Voltage (V)')]
const ENCON = [col('title', 'ENCON measure'), col('category', 'Horizon', 'select', ['Short', 'Mid', 'Long']), col('equipment', 'Target equipment'), col('existing', 'Existing system and losses'), col('proposed', 'Proposed system'), n('elecKwh', 'Electrical saving (kWh/yr)'), n('thermalQty', 'Thermal saving (qty/yr)'), col('thermalUom', 'Thermal UOM'), n('thermalGcv', 'Thermal GCV (blank = gas)'), n('thermalEf', 'Thermal EF (blank = gas)'), n('elecRate', 'Rs/kWh (blank = grid)'), n('thermalRate', 'Rs/thermal unit (blank = gas)'), n('investment', 'Investment (Rs Lakh)'), col('issues', 'Implementation issues')]
const SCOPE3 = [col('category', 'GHG Protocol category', 'select', SCOPE3_CATEGORIES), col('activity', 'Activity'), n('quantity', 'Annual quantity'), col('unit', 'Unit'), n('ef', 'EF (kg CO2e/unit)'), col('source', 'EF source'), col('status', 'Factor status', 'select', FACTOR_STATUS)]
const CIRCULAR = [col('name', 'Machine', 'fixed'), col('lifeStage', 'Life cycle stage', 'select', LIFE_STAGES), col('nineR', '9R strategy', 'select', NINE_R), n('mfaIn', 'Material in (MT/yr)'), n('mfaOut', 'Good output (MT/yr)'), n('mfaWaste', 'Waste / scrap (MT/yr)')]
const PREVIOUS = [col('measure', 'Measure from previous audit'), col('equipment', 'Equipment'), col('year', 'Recommended in FY'), n('estSaving', 'Estimated saving (Rs Lakh/yr)'), n('investment', 'Investment (Rs Lakh)'), col('status', 'Action taken', 'select', ['Implemented', 'Partially implemented', 'Not implemented', 'Dropped']), n('actualElec', 'Achieved saving (kWh/yr)'), n('actualThermal', 'Achieved saving (SCM/yr)'), col('remarks', 'Remarks / reason')]

const OVEN = [['name', 'Oven / furnace', 'text'], ['c', 'Carbon, mass %'], ['h', 'Hydrogen, mass %'], ['o', 'Oxygen, mass %'], ['s', 'Sulphur, mass %'], ['moisture', 'Moisture in fuel %'], ['gcv', 'Fuel GCV (kcal/kg)'], ['o2', 'Flue gas O2 %'], ['co', 'Flue gas CO %'], ['co2', 'Flue gas CO2 %'], ['flueT', 'Flue gas temp (°C)'], ['ambT', 'Ambient air temp (°C)'], ['humidity', 'Air humidity (kg/kg)'], ['surface', 'Surface loss %'], ['openings', 'Openings loss %'], ['other', 'Other losses %'], ['benchmark', 'Benchmark efficiency %']]

const STEPS = [
  ['company', 'Company & audit'], ['process', 'Process flow'], ['energy', 'Energy & production'], ['scope3', 'Scope 3'], ['machines', 'Machines & motors'],
  ['performance', 'Performance'], ['maintenance', 'Maintenance log'], ['encon', 'ENCON & LCA'],
]

const KEYS = {
  company: (a) => [...Object.values(a.meta).filter((v) => !Array.isArray(v)), ...Object.values(a.company)],
  process: (a) => a.processes.flatMap((p) => [p.name, p.description]),
  energy: (a) => [...a.monthly.flatMap((m) => [m.kwh, m.gas, m.l1, m.l2, m.l3]), ...a.sources.flatMap((s) => [s.gcv, s.rate])],
  scope3: (a) => a.scope3.flatMap((r) => [r.activity, r.quantity, r.ef]),
  machines: (a) => [...a.machines.flatMap((m) => [m.name, m.kwh, m.gas]), ...a.motors.flatMap((m) => [m.rated, m.active])],
  performance: (a) => [...Object.values(a.oven), ...Object.values(a.power)],
  maintenance: (a) => [a.pm.machine, a.pm.hours, a.pm.ul, a.pm.ll, ...a.pm.readings.flatMap((r) => [r.time, r.current])],
  encon: (a) => [...a.encon.flatMap((m) => [m.title, m.investment]), ...Object.values(a.lca)],
}
export const progress = (audit, id) => {
  const values = KEYS[id](audit)
  return values.length ? Math.round((values.filter((v) => String(v).trim() !== '').length / values.length) * 100) : 0
}

// A headline figure that flashes and shows the change whenever an input moves it.
function Metric({ label, c, dp }) {
  const previous = useRef(c.value)
  const [change, setChange] = useState({ delta: 0, n: 0 })
  useEffect(() => {
    const before = previous.current
    previous.current = c.value
    if (before !== c.value) setChange(({ n }) => ({ delta: before === null || c.value === null ? 0 : c.value - before, n: n + 1 }))
  }, [c.value])
  const shown = change.delta && Math.abs(change.delta) >= 10 ** -dp / 2
  return (
    <div key={change.n} className={change.n ? 'metric pulse' : 'metric'}>
      <small>{label}</small>
      <b>{c.value === null ? '' : fmt(c.value, dp)} <span>{c.unit}</span></b>
      {c.value === null ? <em className="flag">{VERIFY}</em> : shown ? <em>{change.delta > 0 ? '▲ +' : '▼ '}{fmt(change.delta, dp)}</em> : null}
    </div>
  )
}

function Field({ label, value, onChange, type = 'text' }) {
  const invalid = type === 'number' && value !== '' && (num(value) === null || num(value) < 0)
  return (
    <label>{label}
      <input type={type === 'number' ? 'text' : type} inputMode={type === 'number' ? 'decimal' : undefined} value={value} aria-invalid={invalid || undefined} onChange={(e) => onChange(e.target.value)} />
      {invalid && <small className="problem">Enter a number of 0 or more</small>}
      {value === '' && <small className="flag">{VERIFY}</small>}
    </label>
  )
}

export function Rows({ title, hint, columns, rows, change, fixed, blank, extra, computed = [] }) {
  const [message, setMessage] = useState('')
  const set = (i, key, value) => change((list) => { list[i][key] = value })
  const add = (values = {}) => ({ ...Object.fromEntries(columns.map((c) => [c.key, c.type === 'select' ? c.options[0] : ''])), ...blank, ...values })
  // Pasting a block from Excel fills cells to the right and down from the focused cell.
  const paste = (e, i, j) => {
    const text = e.clipboardData.getData('text')
    if (!/[\t\n]/.test(text.trim())) return
    e.preventDefault()
    const block = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((line) => line.split('\t'))
    change((list) => block.forEach((cells, di) => {
      if (!list[i + di]) { if (fixed) return; list[i + di] = add() }
      cells.forEach((v, dj) => { const c = columns[j + dj]; if (c) list[i + di][c.key] = v.trim() })
    }))
  }
  const upload = async (file) => {
    try {
      const [header, ...body] = parseCsv(await file.text())
      const map = header.map((h) => columns.find((c) => [c.key, c.label, ...(c.aliases ?? [])].some((x) => x.toLowerCase() === h.trim().toLowerCase())))
      if (!map.some(Boolean)) throw new Error(`No matching columns. Use: ${columns.map((c) => c.key).join(', ')}`)
      const parsed = body.slice(0, 2000).map((r) => add(Object.fromEntries(map.flatMap((c, i) => (c ? [[c.key, (r[i] ?? '').trim()]] : [])))))
      change((list) => list.splice(0, list.length, ...parsed))
      setMessage(`Loaded ${parsed.length} rows.`)
    } catch (e) { setMessage(e.message) }
  }
  return (
    <section className="card stack">
      <div className="lca-head"><h2>{title}</h2>
        <span className="row">
          {!fixed && <label className="ghost filebtn">Load CSV<input type="file" accept=".csv" className="sr" onChange={(e) => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = '' }} /></label>}
          {!fixed && <button type="button" className="ghost" onClick={() => change((list) => { list.push(add()) })}>+ Add row</button>}
        </span>
      </div>
      {hint && <p className="muted">{hint}</p>}
      <div className="scroll"><table className="entry">
        <thead><tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}{computed.map(([label]) => <th key={label} scope="col">{label}</th>)}{extra && <th scope="col">Status</th>}{!fixed && <th><span className="sr">Remove</span></th>}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c, j) => (
                <td key={c.key}>
                  {c.type === 'select'
                    ? <select aria-label={`${c.label}, row ${i + 1}`} value={r[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)}>{c.options.map((o) => <option key={o} value={o}>{o || 'Not set'}</option>)}</select>
                    : c.type === 'fixed' ? <b>{r[c.key]}</b>
                    : <input aria-label={`${c.label}, row ${i + 1}`} className={c.type === 'number' ? 'num' : ''} inputMode={c.type === 'number' ? 'decimal' : undefined} type={c.type === 'time' ? 'time' : 'text'}
                        aria-invalid={(c.type === 'number' && String(r[c.key] ?? '') !== '' && !(num(r[c.key]) >= 0)) || undefined}
                        value={r[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)} onPaste={(e) => paste(e, i, j)} />}
                </td>
              ))}
              {computed.map(([label, cell]) => <td key={label} className="computed" data-label={label}>{cell(r, i)}</td>)}
              {extra && <td>{extra(r, i)}</td>}
              {!fixed && <td><button type="button" className="ghost" aria-label={`Remove row ${i + 1}`} onClick={() => change((list) => { list.splice(i, 1) })}>×</button></td>}
            </tr>
          ))}
        </tbody>
      </table></div>
      {!rows.length && <p className="muted">No rows yet.</p>}
      <p className="status" role="status">{message}</p>
    </section>
  )
}

// Read-only pivot of the monthly table and the energy sources table: where each annual figure comes from.
function EnergySummary({ result: r }) {
  const counted = r.sources.filter((s) => s.category !== 'captive')
  const dp = (c, d = 1) => (c.value === null ? null : fmt(c.value, d))
  return (
    <section className="card stack">
      <h2>Energy source summary</h2>
      <p className="muted">Built from the monthly table and the energy sources table. Read only.</p>
      <Table head={['Source', 'Unit', 'Where the quantity comes from', 'Annual qty', 'GCV', 'Million kcal', 'TOE', 'EF', 'EF source', 'tCO2e', 'Scope', 'Cost (Rs lakh)']}
        rows={[...r.sources.map((s) => [s.category === 'captive' ? `${s.name} (not added to total)` : s.name, s.unit, s.origin, s.quantity === null ? null : fmt(s.quantity, 0), s.gcv, dp(s.mkcal), dp(s.toe), s.category === 'grid' ? fmt(s.ef, 3) : s.ef, s.efNote, dp(s.co2), s.scope, dp(s.cost)]),
          ['Total', '', '', '', '', dp(r.mkcal), dp(r.toe), '', '', fmt(counted.reduce((t, s) => t + (s.co2.value ?? 0), 0), 1), '', dp(r.cost)]]} />
      <Table caption="Month by source" head={['Month', 'Electricity (kWh)', 'Gas (SCM)', 'Total (Million kcal)']}
        rows={r.months.rows.map((m) => [m.month, m.kwh, m.gas, dp(m.energy, 2)])} />
    </section>
  )
}

// Worked lines for each motor, opened on demand.
function MotorWorked({ motors }) {
  return (
    <section className="card stack"><h2>Motor loading: worked calculations</h2>
      {motors.map((m, i) => <details key={i}><summary>{m.name}: {m.remark || VERIFY}</summary>{motorWorked(m).map((line, j) => <p key={j} className="muted">{line}</p>)}</details>)}
    </section>
  )
}

export default function ManualInput({ audit, result, update, action, role }) {
  const [step, setStep] = useState('company')
  const [error, setError] = useState('')
  const auditor = role === 'auditor'
  const index = STEPS.findIndex(([id]) => id === step)
  const fields = (title, section, list) => (
    <section className="card stack"><h2>{title}</h2>
      <div className="fields">{list.map(([key, label, type = 'number']) => <Field key={key} label={label} type={type} value={audit[section][key]} onChange={(v) => update((a) => { a[section][key] = v })} />)}</div>
    </section>
  )
  const rows = (title, key, columns, props) => <Rows title={title} columns={columns} rows={audit[key]} change={(fn) => update((a) => fn(a[key]))} {...props} />
  const reset = async (kind) => {
    if (!confirm(`Replace the whole audit with ${kind === 'blank' ? 'an empty audit' : kind === 'xyz' ? 'the XYZ Company sample' : 'the illustrative sample'}? Current entries are lost.`)) return
    try { await action('reset', { kind }); setError('') } catch (e) { setError(e.message) }
  }
  const lineNames = audit.meta.lines

  return (
    <>
      <div className="metrics" aria-label="Live summary" role="group">
        <Metric label="Total energy" c={result.mkcal} dp={1} />
        <Metric label="Energy in TOE" c={result.toe} dp={1} />
        <Metric label="Scope 1" c={result.scope1} dp={1} />
        <Metric label="Scope 2" c={result.scope2} dp={1} />
        <Metric label="Scope 3" c={result.scope3} dp={0} />
        <Metric label="Electrical SEC" c={result.sec.electrical} dp={2} />
        <Metric label="Overall SEC" c={result.sec.toe} dp={5} />
        <Metric label="Overall SEC" c={result.sec.kcalKg} dp={2} />
      </div>
      <nav className="steps" aria-label="Input steps">
        {STEPS.map(([id, label], i) => {
          const done = progress(audit, id)
          return <button key={id} aria-current={id === step ? 'step' : undefined} onClick={() => setStep(id)}><i>{i + 1}</i><span>{label}<small>{done}% filled</small></span><em style={{ width: `${done}%` }} /></button>
        })}
      </nav>
      {error && <p className="problem" role="alert">{error}</p>}

      {step === 'company' && <>
        {fields('Report details', 'meta', [['title', 'Report title', 'text'], ['client', 'Client / designated consumer', 'text'], ['location', 'Plant location', 'text'], ['address', 'Full address', 'text'], ['reportRef', 'Report reference', 'text'], ['version', 'Version', 'text'], ['date', 'Date', 'date'], ['products', 'Products', 'text']])}
        <section className="card stack"><h2>Financial year and production lines</h2>
          <div className="fields">
            <label>Financial year<select value={audit.meta.fy} onChange={(e) => update((a) => { a.meta.fy = e.target.value })}><option>2025-26</option><option>2024-25</option></select></label>
            {lineNames.map((name, i) => <Field key={i} label={`Line ${i + 1} name`} value={name} onChange={(v) => update((a) => { a.meta.lines[i] = v })} />)}
          </div>
        </section>
        {fields('Company profile and capacity', 'company', [['established', 'Year established'], ['rated', 'Rated capacity (MT/yr)'], ['output', 'Saleable product output (MT/yr)'], ['baseline', 'Historical baseline (tCO2e/yr)'], ['baselineSec', 'Baseline SEC (TOE/MT)'], ['otherPlants', 'Other company plants', 'text'], ['otherSectors', 'Other industrial sectors', 'text']])}
        <section className="card stack"><h2>Audit objectives and deliverables</h2>
          {[['objectives', 'Objectives (one per line)'], ['deliverables', 'Deliverables (one per line)']].map(([key, label]) => <label key={key} className="stack">{label}<textarea rows="7" value={audit.framework[key]} onChange={(e) => update((a) => { a.framework[key] = e.target.value })} /></label>)}
        </section>
        {rows('Audit activity schedule', 'schedule', [col('date', 'Date'), col('time', 'Time'), col('activity', 'Activity')])}
        {rows('Measuring instruments used', 'instruments', [col('name', 'Instrument'), col('parameter', 'Parameter'), col('make', 'Make / model'), col('range', 'Range'), col('accuracy', 'Accuracy'), col('calibration', 'Calibration validity')])}
        {auditor && <section className="card row"><button className="ghost" onClick={() => reset('sample')}>Load illustrative sample</button><button className="ghost" onClick={() => reset('blank')}>Start a blank audit</button><button className="ghost" onClick={() => reset('xyz')}>Load XYZ Company sample</button></section>}
        {audit.meta.xyz && <section className="card stack"><p className="sample-mark">{XYZ_NOTICE}</p><Table caption="Values in this sample that are not from the source audit report" head={['Section', 'Value', 'Marked', 'Remark']} rows={DUMMY_VALUES} /></section>}
      </>}

      {step === 'process' && rows('Processes in order, then auxiliary plants', 'processes', PROCESS, { hint: 'Row order is the process flow used for the diagram and material balance.' })}

      {step === 'energy' && <>
        <Rows title="Monthly energy and production (April to March)" hint="Copy a block from Excel and paste it into the first cell." fixed
          columns={[col('month', 'Month', 'fixed'), n('kwh', 'Electricity consumed from grid (kWh)'), n('gas', 'Gas consumed (SCM)'), n('diesel', 'Diesel consumed (L)'), n('lpg', 'LPG consumed (kg)'), n('fo', 'FO / LSHS consumed (kg)'), n('coal', 'Coal consumed (kg)'), n('l1', `${lineNames[0]} output produced (MT)`), n('l2', `${lineNames[1]} output produced (MT)`), n('l3', `${lineNames[2]} output produced (MT)`)]}
          rows={audit.monthly} change={(fn) => update((a) => fn(a.monthly))} />
        <p className="muted">Production = good output produced by the line in that month, not material consumed and not stock remaining.</p>
        {result.months.warnings.map((w) => <p key={`${w.month}${w.line}`} className="problem" role="alert">Warning: {w.text}</p>)}
        {rows('Annual energy sources', 'sources', SOURCE, { hint: `Grid emission factor is set by the financial year (${audit.meta.fy}). Cite a source for every fuel factor.` })}
        <EnergySummary result={result} />
        <section className="card"><Calcs title="Live results" items={[result.mkcal, result.toe, result.scope1, result.scope2, result.sec.electrical, result.sec.toe, result.sec.kcalKg, result.sec.thermal]} /></section>
      </>}

      {step === 'scope3' && <>
        {rows('Scope 3 activity data', 'scope3', SCOPE3, { hint: 'tCO2e = annual quantity × emission factor / 1000. Defaults stay flagged until verified with site or supplier data.', computed: [['tCO2e', (_, i) => fmt(result.scope3Rows[i]?.co2.value ?? null, 1)]] })}
        <section className="card stack"><h2>Scope 3 by category</h2>
          <Table head={['Category', 'tCO2e']} rows={[...Object.entries(result.byCategory).map(([k, v]) => [k, fmt(v, 1)]), ['Total Scope 3', fmt(result.scope3.value, 1)]]} />
        </section>
        <section className="card"><Calcs title="Live Scope 3 calculations" items={[...result.scope3Rows.map((r) => r.co2), result.scope3, result.allScopes]} /></section>
      </>}

      {step === 'machines' && <>
        {rows('Machine-wise annual consumption', 'machines', MACHINE)}
        {rows('Motor loading study', 'motors', MOTOR, {
          hint: 'Bands: below 70 % Under Loading, 70 to 85 % Sufficient Loading, above 85 % Optimal or High Loading. Rated kW on the nameplate is OUTPUT power, so comparing input to it overstates the load; the BEE method divides by efficiency first.',
          computed: [
            ['Electrical loading % (simple)', (_, i) => fmt(result.motors[i]?.loading.value ?? null, 1)],
            ['Motor load % (BEE method)', (_, i) => fmt(result.motors[i]?.bee?.value ?? null, 1)],
            ['Remark', (_, i) => { const remark = result.motors[i]?.remark; return remark ? <span className={`chip ${remark.split(' ')[0].toLowerCase()}`}>{remark}</span> : <span className="flag">{VERIFY}</span> }],
          ],
        })}
        <MotorWorked motors={result.motors} />
      </>}

      {step === 'performance' && <>
        {fields('Fuel, flue gas and air analysis (indirect method)', 'oven', OVEN)}
        <section className="card"><Calcs title="Live oven results" items={[result.oven.excess, ...result.oven.losses, result.oven.efficiency, result.oven.gap]} /></section>
        {fields('Electrical power and power factor', 'power', [['kw', 'Active load (kW)'], ['pfOld', 'Present PF'], ['pfNew', 'Target PF'], ['voltage', 'Voltage (V)'], ['current', 'Current (A)'], ['demand', 'Contract / maximum demand (kVA)'], ['solar', 'Solar / green power (kWh/yr)']])}
        <section className="card"><Calcs title="Live power results" items={Object.values(result.power)} /></section>
      </>}

      {step === 'maintenance' && <>
        {fields('Logging window and limits', 'pm', [['machine', 'Machine', 'text'], ['hours', 'Window (hours)'], ['ul', 'Upper limit (A)'], ['ll', 'Lower limit (A)']])}
        <Rows title="Current, power and THD log" hint="Load a logger CSV or paste from Excel." columns={READING} rows={audit.pm.readings} change={(fn) => update((a) => fn(a.pm.readings))}
          extra={(_, i) => { const flag = result.pm.readings[i]?.flag; return flag ? <b className="problem">{flag}</b> : 'OK' }} />
      </>}

      {step === 'encon' && <>
        <Rows title="Energy conservation measures" hint={auditor ? 'Only accepted measures count in totals and the report.' : 'The auditor accepts measures. Editing an accepted one returns it to draft.'} columns={ENCON} rows={audit.encon} blank={{ status: 'draft', origin: 'Manual' }} change={(fn) => update((a) => fn(a.encon))}
          extra={(m, i) => auditor
            ? <button type="button" className={m.status === 'accepted' ? 'btn' : 'ghost'} aria-pressed={m.status === 'accepted'} onClick={() => update((a) => { a.encon[i].status = m.status === 'accepted' ? 'draft' : 'accepted' })}>{m.status === 'accepted' ? 'Accepted' : 'Accept'}</button>
            : m.status} />
        <Rows title="Machine life cycle stage, 9R strategy and material flow" hint="One row per machine listed under Machines & motors. Leave material blank for utilities that carry no product." fixed columns={CIRCULAR} rows={audit.machines} change={(fn) => update((a) => fn(a.machines))}
          computed={[['Unaccounted (MT)', (_, i) => fmt(result.machines[i]?.mfa?.unaccounted.value ?? null, 1)]]} />
        {rows('Action taken on previous audit recommendations (Form 3)', 'previous', PREVIOUS, { computed: [['Achieved (Rs Lakh/yr)', (_, i) => fmt(result.previous[i]?.achieved?.value ?? null, 2)]] })}
        {fields('Plant-level carbon intensity (gate-to-gate)', 'lca', Object.keys(BLANK.lca).map((k) => [k, { goal: 'Goal', scope: 'Scope', boundary: 'System boundary', unit: 'Functional unit' }[k], 'text']))}
        <p className="note">This is the plant-level figure for the whole site. Product footprints, material flow and circularity are on the <a href="#/lca">LCA page</a>.</p>
        <section className="card stack"><h2>Data quality, assumptions and enclosures</h2>
          <label className="stack">Assumptions and uncertainty<textarea rows="4" value={audit.quality} onChange={(e) => update((a) => { a.quality = e.target.value })} /></label>
        </section>
        {rows('Annexure list', 'enclosures', [col('name', 'Enclosure'), col('reference', 'File / reference'), col('remark', 'Remark')])}
      </>}

      <div className="row between">
        <button className="ghost" disabled={index === 0} onClick={() => setStep(STEPS[index - 1][0])}>← Back</button>
        {index < STEPS.length - 1 ? <button className="btn" onClick={() => { setStep(STEPS[index + 1][0]); scrollTo(0, 0) }}>Next: {STEPS[index + 1][1]} →</button> : <a className="btn" href="#/audit">View dashboard →</a>}
      </div>
    </>
  )
}

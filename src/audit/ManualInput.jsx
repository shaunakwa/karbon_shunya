import { useState } from 'react'
import { parseCsv } from '../data/parse.js'
import { num } from './calc.js'
import { BLANK } from './sample.js'
import { Calcs, Table } from './parts.jsx'

const col = (key, label, type = 'text', options) => ({ key, label, type, options })
const n = (key, label) => col(key, label, 'number')
const PROCESS = [col('name', 'Process / machine'), col('auxiliary', 'Auxiliary?', 'select', ['No', 'Yes']), col('description', 'Notes'), col('input', 'Input material'), n('inputQty', 'Input (MT)'), col('output', 'Output / intermediate'), n('outputQty', 'Output (MT)'), n('waste', 'Waste / scrap (MT)'), col('energy', 'Energy streams')]
const SOURCE = [col('name', 'Energy source'), col('category', 'Type', 'select', ['grid', 'captive', 'renewable', 'solid', 'liquid', 'gas']), col('unit', 'Unit'), n('qty', 'Annual qty (blank = monthly total)'), n('gcv', 'GCV (kcal/unit)'), n('ef', 'EF (kg CO2e/unit)'), col('efSource', 'EF source'), n('rate', 'Cost (Rs/unit)'), n('qtyPower', 'Qty for power'), n('qtyProcess', 'Qty for process heat'), n('qtyRaw', 'Qty as raw material')]
const MACHINE = [col('name', 'Machine'), col('line', 'Line'), n('kwh', 'Electricity (kWh/yr)'), n('gas', 'Gas (MMBTU/yr)')]
const MOTOR = [col('name', 'Motor ID / name'), n('rated', 'Rated (kW)'), n('active', 'Active (kW)'), n('efficiency', 'Motor efficiency % (optional)')]
const READING = [col('time', 'Time', 'time'), n('current', 'Current (A)'), n('kw', 'kW'), n('pf', 'PF'), n('vthd', 'V THD %'), n('ithd', 'I THD %'), n('voltage', 'Voltage (V)')]
const ENCON = [col('title', 'ENCON measure'), col('category', 'Horizon', 'select', ['Short', 'Mid', 'Long']), col('equipment', 'Target equipment'), col('existing', 'Existing system and losses'), col('proposed', 'Proposed system'), n('elecKwh', 'Electrical saving (kWh/yr)'), n('thermalQty', 'Thermal saving (qty/yr)'), col('thermalUom', 'Thermal UOM'), n('thermalGcv', 'Thermal GCV (blank = gas)'), n('thermalEf', 'Thermal EF (blank = gas)'), n('elecRate', 'Rs/kWh (blank = grid)'), n('thermalRate', 'Rs/thermal unit (blank = gas)'), n('investment', 'Investment (Rs Lakh)'), col('issues', 'Implementation issues')]

const OVEN = [['name', 'Oven / furnace', 'text'], ['c', 'Carbon, mass %'], ['h', 'Hydrogen, mass %'], ['o', 'Oxygen, mass %'], ['s', 'Sulphur, mass %'], ['moisture', 'Moisture in fuel %'], ['gcv', 'Fuel GCV (kcal/kg)'], ['o2', 'Flue gas O2 %'], ['co', 'Flue gas CO %'], ['co2', 'Flue gas CO2 %'], ['flueT', 'Flue gas temp (°C)'], ['ambT', 'Ambient air temp (°C)'], ['humidity', 'Air humidity (kg/kg)'], ['surface', 'Surface loss %'], ['openings', 'Openings loss %'], ['other', 'Other losses %'], ['benchmark', 'Benchmark efficiency %']]

const STEPS = [
  ['company', 'Company & audit'], ['process', 'Process flow'], ['energy', 'Energy & production'], ['machines', 'Machines & motors'],
  ['performance', 'Performance'], ['maintenance', 'Maintenance log'], ['encon', 'ENCON & LCA'],
]

const KEYS = {
  company: (a) => [...Object.values(a.meta).filter((v) => !Array.isArray(v)), ...Object.values(a.company)],
  process: (a) => a.processes.flatMap((p) => [p.name, p.description]),
  energy: (a) => [...a.monthly.flatMap((m) => [m.kwh, m.gas, m.l1, m.l2, m.l3]), ...a.sources.flatMap((s) => [s.gcv, s.rate])],
  machines: (a) => [...a.machines.flatMap((m) => [m.name, m.kwh, m.gas]), ...a.motors.flatMap((m) => [m.rated, m.active])],
  performance: (a) => [...Object.values(a.oven), ...Object.values(a.power)],
  maintenance: (a) => [a.pm.machine, a.pm.hours, a.pm.ul, a.pm.ll, ...a.pm.readings.flatMap((r) => [r.time, r.current])],
  encon: (a) => [...a.encon.flatMap((m) => [m.title, m.investment]), ...Object.values(a.lca)],
}
export const progress = (audit, id) => {
  const values = KEYS[id](audit)
  return values.length ? Math.round((values.filter((v) => String(v).trim() !== '').length / values.length) * 100) : 0
}

function Field({ label, value, onChange, type = 'text' }) {
  const invalid = type === 'number' && value !== '' && (num(value) === null || num(value) < 0)
  return (
    <label>{label}
      <input type={type === 'number' ? 'text' : type} inputMode={type === 'number' ? 'decimal' : undefined} value={value} aria-invalid={invalid || undefined} onChange={(e) => onChange(e.target.value)} />
      {invalid && <small className="problem">Enter a number of 0 or more</small>}
    </label>
  )
}

function Rows({ title, hint, columns, rows, change, fixed, blank, extra }) {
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
      const map = header.map((h) => columns.find((c) => [c.key, c.label].some((x) => x.toLowerCase() === h.trim().toLowerCase())))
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
        <thead><tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}{extra && <th scope="col">Status</th>}{!fixed && <th><span className="sr">Remove</span></th>}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c, j) => (
                <td key={c.key}>
                  {c.type === 'select'
                    ? <select aria-label={`${c.label}, row ${i + 1}`} value={r[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)}>{c.options.map((o) => <option key={o}>{o}</option>)}</select>
                    : c.type === 'fixed' ? <b>{r[c.key]}</b>
                    : <input aria-label={`${c.label}, row ${i + 1}`} className={c.type === 'number' ? 'num' : ''} inputMode={c.type === 'number' ? 'decimal' : undefined} type={c.type === 'time' ? 'time' : 'text'}
                        aria-invalid={(c.type === 'number' && String(r[c.key] ?? '') !== '' && !(num(r[c.key]) >= 0)) || undefined}
                        value={r[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)} onPaste={(e) => paste(e, i, j)} />}
                </td>
              ))}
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
    if (!confirm(`Replace the whole audit with ${kind === 'blank' ? 'an empty audit' : 'the synthetic sample'}? Current entries are lost.`)) return
    try { await action('reset', { kind }); setError('') } catch (e) { setError(e.message) }
  }
  const lineNames = audit.meta.lines

  return (
    <>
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
        {fields('Company profile and capacity', 'company', [['established', 'Year established'], ['rated', 'Rated capacity (MT/yr)'], ['output', 'Saleable product output (MT/yr)'], ['baseline', 'Historical baseline (tCO2e/yr)'], ['otherPlants', 'Other company plants', 'text'], ['otherSectors', 'Other industrial sectors', 'text']])}
        {rows('Audit activity schedule', 'schedule', [col('date', 'Date'), col('time', 'Time'), col('activity', 'Activity')])}
        {rows('Measuring instruments used', 'instruments', [col('name', 'Instrument'), col('parameter', 'Parameter'), col('make', 'Make / model'), col('range', 'Range'), col('accuracy', 'Accuracy'), col('calibration', 'Calibration validity')])}
        {auditor && <section className="card row"><button className="ghost" onClick={() => reset('sample')}>Load synthetic sample</button><button className="ghost" onClick={() => reset('blank')}>Start a blank audit</button></section>}
      </>}

      {step === 'process' && rows('Processes in order, then auxiliary plants', 'processes', PROCESS, { hint: 'Row order is the process flow used for the diagram and material balance.' })}

      {step === 'energy' && <>
        <Rows title="Monthly energy and production (April to March)" hint="Copy a block from Excel and paste it into the first cell." fixed
          columns={[col('month', 'Month', 'fixed'), n('kwh', 'Electricity (kWh)'), n('gas', 'Gas (MMBTU)'), n('l1', `${lineNames[0]} (MT)`), n('l2', `${lineNames[1]} (MT)`), n('l3', `${lineNames[2]} (MT)`)]}
          rows={audit.monthly} change={(fn) => update((a) => fn(a.monthly))} />
        {rows('Annual energy sources', 'sources', SOURCE, { hint: `Grid emission factor is set by the financial year (${audit.meta.fy}). Cite a source for every fuel factor.` })}
        <section className="card"><Calcs title="Live results" items={[result.mkcal, result.toe, result.scope1, result.scope2, result.sec.electrical, result.sec.toe]} /></section>
      </>}

      {step === 'machines' && <>
        {rows('Machine-wise annual consumption', 'machines', MACHINE)}
        {rows('Motor loading study', 'motors', MOTOR, { hint: 'Loading = active kW / rated kW. With motor efficiency, a corrected loading is also shown.' })}
        <section className="card"><Table head={['Motor', 'Loading %', 'Corrected %', 'Remark']} rows={result.motors.map((m) => [m.name, m.loading.value === null ? null : Number(m.loading.value.toFixed(1)), m.corrected?.value != null ? Number(m.corrected.value.toFixed(1)) : 'not given', m.remark])} /></section>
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
        {fields('Life cycle assessment definition', 'lca', Object.keys(BLANK.lca).map((k) => [k, { goal: 'Goal', scope: 'Scope', boundary: 'System boundary', unit: 'Functional unit' }[k], 'text']))}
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

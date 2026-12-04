import { Children, cloneElement, isValidElement, useState } from 'react'
import { DUMMY, fmt, num } from './calc.js'
import { energyCharts } from './AuditDashboard.jsx'
import { Calcs, Table, Value, bars, currentChart, lines } from './parts.jsx'
import { STATIC } from './api.js'

const NA = '–' // a cell that is empty by design, unlike missing data
const r2 = (v, dp = 2) => (v === null || v === undefined ? null : fmt(v, dp))

const GLOSSARY = [
  ['kWh', 'Kilowatt-hour, active energy'], ['kVAh', 'Kilovolt-ampere-hour, apparent energy'], ['kVA', 'Kilovolt-ampere, apparent power'], ['kW', 'Kilowatt, active power'],
  ['kvar', 'Kilovolt-ampere reactive'], ['PF', 'Power factor, kW / kVA'], ['THD', 'Total harmonic distortion'], ['GCV', 'Gross calorific value'], ['NG / RLNG', 'Natural gas / regasified liquefied natural gas'],
  ['TOE', 'Tonne of oil equivalent, 10 million kcal'], ['MMBTU', 'Million British thermal units'], ['SCM', 'Standard cubic metre'], ['MT', 'Metric tonne'], ['SEC', 'Specific energy consumption'],
  ['EF', 'Emission factor'], ['CEA', 'Central Electricity Authority'], ['BEE', 'Bureau of Energy Efficiency'], ['ENCON', 'Energy conservation'], ['MEA', 'Mandatory energy audit'],
  ['LCA / LCI / LCIA', 'Life cycle assessment / inventory / impact assessment'], ['GWP', 'Global warming potential'], ['tCO2e', 'Tonnes of carbon dioxide equivalent'],
  ['UL / LL', 'Upper limit / lower limit'], ['CGL / CCL', 'Continuous galvanizing line / colour coating line'], ['DG', 'Diesel generator'],
]
const CATEGORIES = [['Immediate / Short term', 'Operational or housekeeping actions, little or no investment, within about 6 months'], ['Mid term', 'Equipment retrofits with moderate investment, about 6 to 18 months'], ['Long term', 'Capital projects or technology change, beyond 18 months']]
const OBJECTIVES = ['Evaluate the performance of major energy-consuming processes and equipment.', 'Identify gaps against design or expected efficiency benchmarks.', 'Estimate fuel and energy resource consumption and efficiency.', 'Reduce specific energy consumption through audit, technical assistance, process optimisation and technology upgradation.', 'Recommend feasible, cost-effective energy conservation measures.']
const DELIVERABLES = ['Field visit for data collection', 'Data analysis and report preparation', 'Deviation from design, causes and operational measures', 'Energy conservation opportunities and performance improvement', 'MEA report, Form-2 and Form-3 submission', 'Personnel energy-efficiency training programme']

function Figure({ title, spec, children, data }) {
  return (
    <figure className="fig">
      {children}
      <figcaption><b className="figno">{title}</b><small>Visual: {spec}</small></figcaption>
      {data && <Table head={data.head} rows={data.rows} caption="Backing data" />}
    </figure>
  )
}

// Figures are numbered in reading order.
function number(node, counter) {
  if (!isValidElement(node)) return node
  if (node.type === Figure) return cloneElement(node, { title: `Figure ${++counter.n}. ${node.props.title}` })
  if (!node.props.children) return node
  return cloneElement(node, undefined, ...Children.toArray(node.props.children).map((c) => number(c, counter)))
}

const Section = ({ n, title, children }) => <section className="sec"><h2>{n}. {title}</h2>{children}</section>
const Prose = ({ text, empty = 'Run AI drafting to write this part.' }) => (text
  ? <div className="prose"><span className="ai-tag">AI draft · auditor to verify</span><p>{text}</p></div>
  : <p><mark className="dummy">{DUMMY}</mark> {empty}</p>)

function Pfd({ processes }) {
  const main = processes.filter((p) => p.auxiliary !== 'Yes')
  if (!main.length) return <p><mark className="dummy">{DUMMY}</mark> Add processes to draw the diagram.</p>
  const w = 190, h = 190
  return (
    <svg viewBox={`0 0 ${w * main.length} ${h}`} className="pfd" role="img" aria-label={`Process flow: ${main.map((p) => p.name).join(' to ')}`}>
      {main.map((p, i) => (
        <g key={i} transform={`translate(${i * w},0)`}>
          <text x="85" y="16">{(p.energy || DUMMY).slice(0, 30)}</text>
          <path d="M85 24V62M80 54l5 8 5-8" className="energy" />
          <rect x="20" y="66" width="130" height="56" rx="8" />
          <text x="85" y="99" className="name">{(p.name || DUMMY).slice(0, 20)}</text>
          <text x="85" y="144">Out: {(p.output || DUMMY).slice(0, 24)}</text>
          <text x="85" y="162">{p.outputQty ? `${fmt(num(p.outputQty), 0)} MT` : DUMMY}</text>
          <text x="85" y="180">Waste: {p.waste ? `${fmt(num(p.waste), 0)} MT` : DUMMY}</text>
          {i < main.length - 1 && <path d="M152 94h56M200 89l8 5-8 5" />}
        </g>
      ))}
    </svg>
  )
}

export default function Report({ audit, result: r, role, ai, action, update }) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [signer, setSigner] = useState('')
  const auditor = role === 'auditor'
  const draft = audit.ai
  const e = r.encon
  const c = energyCharts(audit, r)
  const m = audit.meta
  const names = m.lines
  const issued = Boolean(audit.approval) && r.missing.length === 0
  const grid = r.sources.filter((s) => s.category === 'grid')

  const run = async (label, work) => {
    setBusy(label); setMessage('')
    try { await work() } catch (err) { setMessage(err.message) }
    setBusy('')
  }
  const readTemplate = async (file) => {
    if (file.size > 5 * 1024 * 1024) throw new Error('File is larger than 5 MB')
    const type = file.name.split('.').pop().toLowerCase()
    let text = ''
    if (type === 'txt' || type === 'md') text = await file.text()
    else if (type === 'docx') text = (await (await import('mammoth')).default.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
    else if (type === 'pdf') {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
      try {
        const doc = await task.promise
        for (let n = 1; n <= doc.numPages; n++) text += (await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n'
      } finally { await task.destroy() }
    } else throw new Error('Use a .docx, .pdf, .txt or .md file')
    if (!text.trim()) throw new Error('No text found. Scanned documents are not supported.')
    update((a) => { a.template = { name: file.name, text: text.slice(0, 20000) } })
    setMessage(`Format "${file.name}" loaded${text.length > 20000 ? ' (first 20,000 characters)' : ''}. Run AI drafting to apply it.`)
  }
  // The model proposes a percentage; the saving itself is computed here.
  const addSuggestion = (s) => update((a) => {
    const machine = a.machines.find((x) => x.name === s.machine)
    const electrical = s.savingType === 'electrical'
    const base = num(machine?.[electrical ? 'kwh' : 'gas'])
    const pct = Math.min(100, Math.max(0, s.savingPercent))
    const saving = base === null ? '' : String(Math.round((base * pct) / 100))
    a.encon.push({ title: s.title, category: s.category, equipment: s.machine, existing: s.existing, proposed: s.proposed, elecKwh: electrical ? saving : '', thermalQty: electrical ? '' : saving, thermalUom: '', thermalGcv: '', thermalEf: '', elecRate: '', thermalRate: '', investment: '', issues: s.issues, status: 'draft', origin: 'AI estimate', basis: `AI estimate ${pct}% of ${fmt(base, 0)} ${electrical ? 'kWh' : 'MMBTU'}/yr (${s.machine}) = ${saving || DUMMY}. ${s.basis}` })
  })

  const encRows = e.list.map((x, i) => [i + 1, x.title, x.category, r2(x.elec, 0), r2(x.elecCost.value), x.thermal ? `${fmt(x.thermal)} ${x.uom}` : '0', r2(x.thermalCost.value), r2(x.savings.value), x.investment || null, r2(x.payback.value, 1)])
  const ENC_HEAD = ['Sr. No.', 'ENCON Measure Title', 'Implementation Category', 'Annual Electrical Savings (kWh)', 'Annual Electrical Cost Savings (Rs Lakh)', 'Annual Thermal Savings (Qty & UOM)', 'Annual Thermal Cost Savings (Rs Lakh)', 'Total Annual Savings (Rs Lakh)', 'Investment Made (Rs Lakh)', 'Simple Payback (Months)']
  const totalRow = [NA, 'Total', NA, r2(e.elec, 0), r2(e.elecCost.value), e.thermalText, r2(e.thermalCost.value), r2(e.savings.value), r2(e.investment.value), r2(e.payback.value, 1)]
  const monthHead = ['Month', 'Electricity (kWh)', 'Gas (MMBTU)', 'Gas (Million kcal)', 'Combined (Million kcal)', ...names.map((x) => `${x} (MT)`)]
  const cols = r.months.columns
  const monthRows = [
    ...r.months.rows.map((x) => [x.month, r2(num(x.kwh), 0), r2(num(x.gas), 0), r2(x.gasMkcal.value, 1), r2(x.energy.value, 1), r2(num(x.l1), 0), r2(num(x.l2), 0), r2(num(x.l3), 0)]),
    ...[['Total (12 months)', 'total'], ['Monthly average (total ÷ 12)', 'average'], ['Minimum', 'min'], ['Maximum', 'max']].map(([label, k]) => [label, ...['kwh', 'gas', 'gasMkcal', 'energy', 'l1', 'l2', 'l3'].map((x) => r2(cols[x][k], 1))]),
  ]
  const sourceHead = ['Energy Source', 'Unit', 'Quantity Consumed', 'GCV (kcal/Unit)', 'Million kcal/Yr', 'TOE/Yr', 'CO2 EF', 'EF UoM', 'Total tCO2e']
  const sourceRows = [...r.sources.map((s) => [s.name, s.unit, r2(s.quantity, 0), s.gcv || null, r2(s.mkcal.value), r2(s.toe.value), s.category === 'captive' ? 'under fuel' : s.ef, `kg CO2e/${s.unit}`, r2(s.co2.value)]),
    ['Total (captive generation excluded)', NA, NA, NA, r2(r.mkcal.value), r2(r.toe.value), NA, NA, r2(r.emissions.value)]]
  const pct = (v) => (v === null || !r.emissions.value ? null : `${fmt((v / r.emissions.value) * 100, 1)}%`)
  const form1 = (list) => list.map((s) => [s.name, s.unit, s.gcv || null, r2(s.quantity, 0), s.qtyPower || null, s.qtyProcess || (s.category === 'gas' ? r2(s.quantity === null ? null : s.quantity - (num(s.qtyPower) ?? 0) - (num(s.qtyRaw) ?? 0), 0) : null), s.qtyRaw || null, r2(s.mkcal.value), r2(s.toe.value), r2(s.cost.value)])

  const body = (
    <article className="report">
      {!issued && <p className="watermark">DRAFT. {r.missing.length ? `${r.missing.length} calculations are missing data. ` : ''}{audit.approval ? '' : 'Not yet signed off by the auditor.'}</p>}

      <section className="sec cover">
        <p className="kicker">Karbon Shunya</p><h1>{m.title || DUMMY}</h1>
        <Table head={['Item', 'Detail']} rows={[['Client name', m.client || null], ['Plant location', m.location || null], ['Audit period / FY', m.fy], ['Prepared by', 'Karbon Shunya Audit Team'], ['Report reference', m.reportRef || null], ['Version', m.version || null], ['Date', m.date || null], ['Status', issued ? `Issued · signed off by ${audit.approval.by} on ${audit.approval.at.slice(0, 10)}` : 'Draft']]} />
      </section>

      <Section n="1" title="Executive Summary">
        <Table head={['Indicator', 'Value', 'Unit']} rows={[['Total energy', r2(r.mkcal.value), 'Million kcal'], ['Total energy', r2(r.toe.value), 'TOE'], ['Scope 1 + Scope 2', r2(r.emissions.value), 'tCO2e'], ['Accepted annual savings', r2(e.savings.value), 'Rs Lakh'], ['Investment', r2(e.investment.value), 'Rs Lakh'], ['Simple payback', r2(e.payback.value, 1), 'months'], ['CO2 reduction', r2(e.co2.value), 'tCO2e/yr']]} />
        <Prose text={draft?.executiveSummary} />
        <h3>Key performance gaps</h3>
        {draft?.performanceGaps?.length ? <div className="prose"><span className="ai-tag">AI draft · auditor to verify</span><ul>{draft.performanceGaps.map((g, i) => <li key={i}>{g}</li>)}</ul></div> : <Prose />}
        <h3>Master ENCON measures summary</h3>
        <Table head={ENC_HEAD} rows={[...encRows, totalRow]} />
        <Calcs items={[r.mkcal, r.toe, r.emissions, e.savings, e.payback]} />
      </Section>

      <Section n="2" title="Abbreviations, Nomenclature and Glossary"><Table head={['Term', 'Meaning']} rows={GLOSSARY} /></Section>

      <Section n="3" title="Audit Framework, Objectives, Deliverables and Schedule">
        <h3>3.1 Objectives</h3><ol>{OBJECTIVES.map((o) => <li key={o}>{o}</li>)}</ol>
        <h3>3.2 Deliverables</h3><ol type="i">{DELIVERABLES.map((o) => <li key={o}>{o}</li>)}</ol>
        <h3>3.3 Implementation categories</h3><Table head={['Category', 'Criteria']} rows={CATEGORIES} />
        <h3>3.4 Audit activity schedule</h3><Table head={['Date', 'Time', 'Activity']} rows={audit.schedule.map((s) => [s.date, s.time, s.activity])} />
        <h3>3.5 Measuring instruments used</h3><Table head={['Instrument', 'Parameter', 'Make / model', 'Range', 'Accuracy', 'Calibration validity']} rows={audit.instruments.map((s) => [s.name, s.parameter, s.make, s.range, s.accuracy, s.calibration])} />
      </Section>

      <Section n="4" title="Company Profile, Plant Capacity and Process Overview">
        <h3>4.1 Company and plant profile (input)</h3>
        <Table head={['Item', 'Value']} rows={[['Year established', audit.company.established || null], ['Rated capacity (MT/yr)', audit.company.rated || null], ['Actual output (MT/yr)', audit.company.output || null], ['Capacity utilisation (%)', r2(r.utilisation.value, 1)], ['Other plants', audit.company.otherPlants || null], ['Other industrial sectors', audit.company.otherSectors || null]]} />
        <Calcs items={[r.utilisation]} />
        <h3>4.2 Processes and overview</h3>
        {audit.processes.map((p, i) => <div key={i}><h4>{i + 1}. {p.name || DUMMY}{p.auxiliary === 'Yes' && ' (auxiliary)'}</h4><p>{p.description || DUMMY}</p><Prose text={draft?.processOverviews?.find((o) => o.name === p.name)?.overview} /></div>)}
        <h3>4.3 Material flow balance</h3>
        <Table head={['Stage', 'Input', 'Input (MT)', 'Output', 'Output (MT)', 'Waste / scrap (MT)', 'Unaccounted (MT) = Input − Output − Waste']} rows={audit.processes.filter((p) => p.auxiliary !== 'Yes').map((p) => {
          const v = [num(p.inputQty), num(p.outputQty), num(p.waste)]
          return [p.name, p.input, p.inputQty || null, p.output, p.outputQty || null, p.waste || null, v.includes(null) ? null : `${fmt(v[0])} − ${fmt(v[1])} − ${fmt(v[2])} = ${fmt(v[0] - v[1] - v[2])}`]
        })} />
        <h3>4.4 Process flow diagram</h3>
        <Figure title="Process flow with material and energy streams" spec="Block diagram, left to right; dashed arrows are energy inputs"><Pfd processes={audit.processes} /></Figure>
      </Section>

      <Section n="5" title="Plant-wise and Month-wise Energy and Production">
        <h3>5.1 Annual energy and carbon summary</h3>
        <Table head={sourceHead} rows={sourceRows} />
        <Calcs items={r.sources.flatMap((s) => [s.mkcal, s.toe, s.co2])} />
        <Figure title="Energy share by source (TOE)" spec="Pie chart" data={{ head: ['Source', 'TOE/yr', 'Share %'], rows: r.sources.filter((s) => s.category !== 'captive').map((s) => [s.name, r2(s.toe.value), r.toe.value && s.toe.value !== null ? fmt((s.toe.value / r.toe.value) * 100, 1) : null]) }}>{c.share}</Figure>
        <Figure title="Energy by source" spec="Bar chart, TOE per year">{c.toe}</Figure>
        <h3>5.2 Month-wise energy and production</h3>
        <Table head={monthHead} rows={monthRows} />
        <p className="muted">Formulas: Gas (Million kcal) = MMBTU × 0.252. Combined = kWh × 860 / 1,000,000 + gas Million kcal.{cols.kwh.count < 12 && ` ${DUMMY}: only ${cols.kwh.count} of 12 months of electricity are entered.`}</p>
        <Calcs items={r.months.rows.flatMap((x) => [x.gasMkcal, x.energy])} />
        <Figure title="Production against electricity and gas" spec="Multi-series line chart; data in table 5.2">{c.monthly}</Figure>
      </Section>

      <Section n="6" title="Carbon Footprint">
        <h3>6.1 Scope 1: direct fuel combustion</h3>
        <Calcs items={r.sources.filter((s) => s.scope === 1).flatMap((s) => [s.mkcal, s.co2]).concat(r.scope1)} />
        <h3>6.2 Scope 2: purchased electricity</h3>
        <p>Utility bills give total energy and therefore total Scope 2 CO2. They cannot show when or where energy is used. Combining bills with sub-meter and logger data exposes waste, idle running and specific fixes.</p>
        <Table caption="Inputs" head={['Input', 'Value', 'Unit']} rows={[['Active energy (not kVAh)', r2(grid[0]?.quantity, 0), 'kWh'], ['Billing period', m.fy, 'FY'], ['Power factor', audit.power.pfOld || null, NA], ['Contract / maximum demand', audit.power.demand || null, 'kVA'], ['Solar / green power', audit.power.solar || null, 'kWh/yr'], ['Production', audit.company.output || null, 'MT'], ['Grid emission factor', grid[0]?.ef, `kg CO2/kWh (${grid[0]?.efNote ?? DUMMY})`]]} />
        <Table caption="Logger statistics" head={['Parameter', 'Mean', 'Peak', 'Minimum']} rows={[['Power (kW)', 'kw'], ['Power factor', 'pf'], ['Voltage THD (%)', 'vthd'], ['Current THD (%)', 'ithd'], ['Current (A)', 'current'], ['Voltage (V)', 'voltage']].map(([label, k]) => [label, r2(r.pm.logged[k].average), r2(r.pm.logged[k].max), r2(r.pm.logged[k].min)])} />
        <Calcs items={[...grid.map((s) => s.co2), r.sec.intensity, e.co2, r.pm.kwh, ...Object.values(r.power)]} />
        <Figure title="Monthly Scope 2 emissions" spec="Bar chart, tCO2" data={{ head: ['Month', 'kWh', 'tCO2'], rows: r.months.rows.map((x) => [x.month, r2(num(x.kwh), 0), r2(x.co2.value)]) }}>{c.scope2}</Figure>
        <Calcs title="Monthly Scope 2 calculations" items={r.months.rows.map((x) => x.co2)} />
        <Figure title="Active power and current profile" spec="Two-axis line chart; data in Annexure">{lines(audit.pm.readings.map((x) => x.time), [['Active power (kW)', audit.pm.readings.map((x) => num(x.kw)), 'kW'], ['Current (A)', audit.pm.readings.map((x) => num(x.current)), 'A']], 'Power and current profile')}</Figure>
        <Figure title="Power factor and THD trend" spec="Two-axis line chart; data in Annexure">{lines(audit.pm.readings.map((x) => x.time), [['PF', audit.pm.readings.map((x) => num(x.pf)), 'PF'], ['V THD %', audit.pm.readings.map((x) => num(x.vthd)), '%'], ['I THD %', audit.pm.readings.map((x) => num(x.ithd)), '%']], 'Power factor and THD trend')}</Figure>
        <Figure title="Voltage and current profile" spec="Two-axis line chart; data in Annexure">{lines(audit.pm.readings.map((x) => x.time), [['Voltage (V)', audit.pm.readings.map((x) => num(x.voltage)), 'V'], ['Current (A)', audit.pm.readings.map((x) => num(x.current)), 'A']], 'Voltage and current profile')}</Figure>
        <h3>6.3 Consolidated emissions</h3>
        <Table head={['Source', 'Scope', 'tCO2e', 'Share']} rows={[...r.sources.filter((s) => s.category !== 'captive').map((s) => [s.name, s.scope, r2(s.co2.value), pct(s.co2.value)]), ['Total Scope 1', 1, r2(r.scope1.value), pct(r.scope1.value)], ['Total Scope 2', 2, r2(r.scope2.value), pct(r.scope2.value)], ['Combined', '1 + 2', r2(r.emissions.value), pct(r.emissions.value)], ['Historical baseline', NA, audit.company.baseline || null, NA]]} />
        <Calcs items={[r.scope1, r.scope2, r.emissions, r.baseline]} />
      </Section>

      <Section n="7" title="Life Cycle Assessment">
        <Table head={['Element', 'Definition']} rows={[['Goal', audit.lca.goal || null], ['Scope', audit.lca.scope || null], ['System boundary', audit.lca.boundary || null], ['Functional unit', audit.lca.unit || null]]} />
        <Table caption="Life cycle inventory" head={['Input', 'Per MT finished product', 'Unit']} rows={r.lca.inventory.map((x) => [x.label, r2(x.value, 3), x.unit])} />
        <Table caption="Life cycle impact assessment" head={['Category', 'Result', 'Unit']} rows={[['Global warming potential', r2(r.lca.gwp.value), 'kg CO2e/MT'], ['Cumulative energy demand (site)', r2(r.lca.ced.value), 'MJ/MT'], ['Largest emission hotspot', r.lca.hotspot, NA]]} />
        <Calcs items={[...r.lca.inventory, r.lca.gwp, r.lca.ced]} />
        <Prose text={draft?.lcaInterpretation} />
      </Section>

      <Section n="8" title="Machine-wise and Line-wise Performance">
        <h3>8.1 Machine consumption and analytics</h3>
        <Table head={['Machine', 'Line', 'kWh/yr', 'Gas MMBTU/yr', 'Million kcal', 'Share %']} rows={[...r.machines.map((x) => [x.name, x.line, r2(num(x.kwh), 0), r2(num(x.gas), 0), r2(x.energy.value), r2(x.share.value, 1)]), ['Combined', NA, NA, NA, r2(r.machineTotal.value), r.machineTotal.value === null ? null : '100']]} />
        <Calcs items={r.machines.flatMap((x) => [x.energy, x.share])} />
        <Figure title="Machine share of energy" spec="Pie chart">{c.machineShare}</Figure>
        <Figure title="Machine energy, highest consumer in red" spec="Bar chart, Million kcal">{c.machineBars}</Figure>
        <h3>8.2 Line data and specific energy consumption</h3>
        <Table head={['Line', 'Annual production (MT)']} rows={names.map((x, i) => [x, r2(cols[`l${i + 1}`].total, 0)])} />
        <Calcs items={[...Object.values(r.sec)]} />
        <h3>8.3 {audit.oven.name || 'Oven'}: indirect method</h3>
        <Table caption="Inputs" head={['Parameter', 'Value']} rows={[['Carbon %', 'c'], ['Hydrogen %', 'h'], ['Oxygen %', 'o'], ['Sulphur %', 's'], ['Moisture %', 'moisture'], ['GCV kcal/kg', 'gcv'], ['Flue O2 %', 'o2'], ['Flue CO %', 'co'], ['Flue CO2 %', 'co2'], ['Flue temperature °C', 'flueT'], ['Ambient temperature °C', 'ambT'], ['Humidity kg/kg', 'humidity'], ['Benchmark efficiency %', 'benchmark']].map(([label, k]) => [label, audit.oven[k] || null])} />
        <Table caption="Heat loss breakdown" head={['Loss', '%']} rows={[...r.oven.losses.map((x) => [x.label, r2(x.value)]), ['Total losses', r2(r.oven.lossTotal.value)], ['Efficiency', r2(r.oven.efficiency.value)], ['Gap to benchmark (points)', r2(r.oven.gap.value)]]} />
        <Calcs items={[r.oven.theoretical, r.oven.excess, r.oven.actual, r.oven.gas, ...r.oven.losses, r.oven.efficiency, r.oven.gap]} />
        <h4>Deviation analysis and operational measures</h4><Prose text={draft?.deviationAnalysis} />
        <h3>8.4 Motor loading study</h3>
        <Table head={['Motor ID / Name', 'Rated Power (kW)', 'Active Power (kW)', 'Electrical Loading (%)', 'Loading Remark', 'Efficiency-corrected (%)']} rows={r.motors.map((x) => [x.name, x.rated || null, x.active || null, r2(x.loading.value, 1), x.remark, x.corrected ? r2(x.corrected.value, 1) : 'not given'])} />
        <Calcs items={r.motors.flatMap((x) => [x.loading, x.corrected])} />
      </Section>

      <Section n="9" title="Predictive Maintenance: Current against Time">
        <Table head={['Machine', 'Logging window (h)', 'UL (A)', 'LL (A)', 'Readings outside limits']} rows={[[audit.pm.machine || null, audit.pm.hours || null, audit.pm.ul || null, audit.pm.ll || null, r.pm.breaches.length]]} />
        <Figure title="Current against time with upper and lower limits" spec="Line chart; dashed limit lines; breaches marked in red">{currentChart(audit, r.pm)}</Figure>
        <Table caption="Anomaly diagnostics" head={['Time', 'Current (A)', 'Breach', 'Likely root causes (to verify)', 'Maintenance actions']} rows={r.pm.breaches.map((b) => { const a = draft?.anomalies?.find((x) => x.time === b.time); return [b.time, b.current, b.flag, a?.rootCauses || null, a?.actions || null] })} />
      </Section>

      <Section n="10" title="Energy Conservation Measures and General Tips">
        {e.list.map((x, i) => (
          <div key={i} className="sheet">
            <h3>ENCON {i + 1}: {x.title}</h3>
            <Table head={['Item', 'Detail']} rows={[['Implementation category', x.category], ['Target equipment', x.equipment || null], ['Existing system and losses', x.existing || null], ['Proposed system', x.proposed || null], ['Electrical saving (kWh/yr)', r2(x.elec, 0)], ['Thermal saving', `${fmt(x.thermal)} ${x.uom}/yr`], ['Annual cost saving (Rs Lakh)', r2(x.savings.value)], ['CO2 reduction (tCO2e/yr)', r2(x.co2.value)], ['Investment (Rs Lakh)', x.investment || null], ['Simple payback (months)', r2(x.payback.value, 1)], ['Implementation issues', x.issues || null], ['Source of saving estimate', x.basis || x.origin || 'Entered by user']]} />
            <Calcs items={[x.elecCost, x.thermalCost, x.savings, x.toe, x.co2, x.payback]} />
          </div>
        ))}
        {!e.list.length && <p><mark className="dummy">{DUMMY}</mark> No accepted measures.</p>}
        <Figure title="Annual emissions before and after accepted measures" spec="Bar chart, tCO2e" data={{ head: ['Case', 'tCO2e/yr'], rows: [['Before', r2(r.emissions.value)], ['After', r.emissions.value === null || e.co2.value === null ? null : fmt(r.emissions.value - e.co2.value)]] }}>
          {bars(['Before', 'After'], [['tCO2e per year', [r.emissions.value, r.emissions.value === null || e.co2.value === null ? null : r.emissions.value - e.co2.value]]], 'tCO2e', 'Emissions before and after')}
        </Figure>
        <h3>General energy conservation tips</h3>
        {draft?.generalTips?.length ? <div className="prose"><span className="ai-tag">AI draft · auditor to verify</span><Table head={['Equipment / process', 'Tip']} rows={draft.generalTips.map((t) => [t.area, t.tip])} /></div> : <Prose />}
      </Section>

      <Section n="11" title="Data Quality, Assumptions, Uncertainty and Enclosures">
        <p>{audit.quality || DUMMY}</p>
        <Table caption="Emission factors, calorific values and tariffs" head={['Source', 'GCV (kcal/unit)', 'EF', 'EF reference', 'Tariff (Rs/unit)']} rows={r.sources.map((s) => [s.name, s.gcv || null, s.ef, s.efNote || null, s.rate || null])} />
        <p><b>Uncertainty:</b> results carry the accuracy of the instruments listed in 3.5 and represent a logging window of {audit.pm.hours || DUMMY} hours; short windows may not reflect seasonal or product-mix variation. The oven dry flue gas mass is approximated from fuel analysis.</p>
        {r.missing.length > 0 && <><h3>Calculations awaiting data</h3><ul>{r.missing.map((x) => <li key={x}><mark className="dummy">{DUMMY}</mark> {x}</li>)}</ul></>}
        <h3>Annexure A: enclosure list</h3><Table head={['Enclosure', 'File / reference', 'Remark']} rows={audit.enclosures.map((x) => [x.name, x.reference || null, x.remark])} />
        <h3>Annexure B: logger readings</h3><Table head={['Time', 'Current (A)', 'kW', 'PF', 'V THD %', 'I THD %', 'Voltage (V)']} rows={audit.pm.readings.map((x) => [x.time, x.current, x.kw, x.pf, x.vthd, x.ithd, x.voltage])} />
      </Section>

      <section className="sec form">
        <h2>Form 1: Validated Data on Energy Consumed and SEC per Unit of Production</h2>
        <Table head={['Field', 'Detail']} rows={[['Financial year', m.fy], ['Designated consumer / plant', m.client || null], ['Address', m.address || null], ['Products and annual production', m.products && audit.company.output ? `${m.products}: ${fmt(num(audit.company.output))} MT` : null]]} />
        <h3>Part A: Electricity consumption</h3>
        <Table head={['Source / Feeder', 'Quantity (kWh)', 'GCV / Conversion (kcal/kWh)', 'Million kcal', 'TOE', 'Cost (Rs Lakh)']} rows={[...r.sources.filter((s) => s.electric).map((s) => [s.category === 'captive' ? `${s.name} (not added to total)` : s.name, r2(s.quantity, 0), s.gcv, r2(s.mkcal.value), r2(s.toe.value), r2(s.cost.value)])]} />
        <h3>Part B: Fuel consumption</h3>
        <Table head={['Fuel', 'Unit', 'Avg GCV (kcal/unit)', 'Qty purchased', 'Qty for power gen.', 'Qty for process heat', 'Qty as raw material', 'Million kcal', 'TOE', 'Cost (Rs Lakh)']} rows={form1(r.sources.filter((s) => !s.electric))} />
        <h3>Part C: Total energy and SEC</h3>
        <Calcs items={[r.mkcal, r.toe, r.cost, r.sec.toe, r.sec.electrical, r.sec.thermal]} />
        <div className="sign"><p>Signature of Energy Manager: ______________</p><p>Signature of Accredited Energy Auditor: ______________</p><p>Date: ______________</p></div>
      </section>

      <section className="sec form">
        <h2>Form 2: Energy Saving Measures Recommended in the Energy Audit Report</h2>
        <Table head={['Field', 'Detail']} rows={[['Financial year', m.fy], ['Designated consumer / plant', m.client || null], ['Audit report reference and date', m.reportRef && m.date ? `${m.reportRef} / ${m.date}` : null]]} />
        <Table head={['Sr. No.', 'Measure title and description', 'Target equipment / process', 'Horizon', 'Electrical savings (kWh)', 'Thermal savings', 'Energy savings (TOE/yr)', 'Cost savings (Rs Lakh/yr)', 'Investment (Rs Lakh)', 'Payback (months)', 'Risks']}
          rows={[...e.list.map((x, i) => [i + 1, `${x.title}: ${x.existing} → ${x.proposed}`, x.equipment, x.category, r2(x.elec, 0), x.thermal ? `${fmt(x.thermal)} ${x.uom}` : '0', r2(x.toe.value, 3), r2(x.savings.value), x.investment || null, r2(x.payback.value, 1), x.issues || 'None stated']), [NA, 'Total', NA, NA, r2(e.elec, 0), e.thermalText, r2(e.toe.value, 3), r2(e.savings.value), r2(e.investment.value), r2(e.payback.value, 1), NA]]} />
        <p className="muted">Total payback is investment-weighted: total investment / total annual saving × 12.</p>
        <div className="sign"><p>Signature of Accredited Energy Auditor: ______________</p><p>Countersigned by Energy Manager: ______________</p><p>Date: ______________</p></div>
      </section>

      {draft?.templateSections?.length > 0 && (
        <section className="sec form">
          <h2>Annexure C: Report in the uploaded format ({audit.template.name})</h2>
          <div className="prose"><span className="ai-tag">AI draft · auditor to verify</span>{draft.templateSections.map((s, i) => <div key={i}><h3>{s.heading}</h3><p>{s.content}</p></div>)}</div>
        </section>
      )}
    </article>
  )

  return (
    <>
      <div className="card stack controls">
        <div className="row">
          <button className="btn" onClick={() => print()}>Export PDF</button>
          {auditor && <button className="ghost" disabled={Boolean(busy) || !ai} onClick={() => run('ai', async () => { await action('ai'); setMessage('AI draft added to the report.') })}>{busy === 'ai' ? 'Drafting… this can take a few minutes' : 'Run AI drafting'}</button>}
          <label className="ghost filebtn">Upload report format<input type="file" accept=".docx,.pdf,.txt,.md" className="sr" onChange={(ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) run('template', () => readTemplate(f)) }} /></label>
          {audit.template.name && <button className="ghost" onClick={() => update((a) => { a.template = { name: '', text: '' } })}>Remove “{audit.template.name}”</button>}
        </div>
        <p className="muted">Export PDF opens the print window. Choose “Save as PDF”, set Paper size to A4 and Layout to Landscape, and tick “Background graphics”. In Chrome or Edge, also tick “Prefer CSS page size” if it appears.{auditor && !ai && (STATIC ? ' AI drafting is off in the online demo.' : ' AI drafting is off: add GEMINI_API_KEY to .env and restart the server.')}{auditor && ai && ` AI drafting sends this audit’s data and uploaded format to ${ai}.`}</p>
        {auditor && !audit.approval && <form className="row" onSubmit={(ev) => { ev.preventDefault(); run('approve', () => action('approve', { name: signer })) }}><input className="signer" aria-label="Signing auditor name" placeholder="Signing auditor name" value={signer} onChange={(ev) => setSigner(ev.target.value)} /><button className="ghost" disabled={!signer.trim() || r.missing.length > 0}>Sign off report</button>{r.missing.length > 0 && <small>Resolve missing data first.</small>}</form>}
        <p className="status" role="status">{message}</p>
      </div>
      {auditor && draft?.enconSuggestions?.length > 0 && (
        <section className="card stack controls"><h2>AI ENCON suggestions</h2><p className="muted">The percentage is an AI estimate. Code computes the saving. Added measures stay in draft until you accept them under Manual input.</p>
          {draft.enconSuggestions.map((s, i) => <div key={i} className="suggest"><div><b>{s.title}</b><small>{s.machine} · {s.savingType} · {s.savingPercent}% · {s.basis}</small></div>
            <button className="ghost" disabled={audit.encon.some((x) => x.title === s.title)} onClick={() => addSuggestion(s)}>{audit.encon.some((x) => x.title === s.title) ? 'Added' : 'Add as draft'}</button></div>)}
        </section>
      )}
      {number(body, { n: 0 })}
    </>
  )
}

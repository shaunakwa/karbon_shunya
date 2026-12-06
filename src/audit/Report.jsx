import { Children, cloneElement, isValidElement, useState } from 'react'
import { DEFAULT_NOTE, GRID_EF, VERIFY, fmt, motorWorked, num } from './calc.js'
import { ENERGY_NOTE, conclusion, keyFindings, splitLine } from './findings.js'
import { energyCharts } from './AuditDashboard.jsx'
import { Calcs, Flag, Table, bars, currentChart, lines } from './parts.jsx'
import { DiagnosticFlow, EnergyLossFlow, LcaBoundary, MassFlow, ProductFlow, Roadmap, balance } from './diagrams.jsx'
import { SAMPLE_NOTICE } from './sample.js'
import SignatureBlock from './SignatureBlock.js'
import { DUMMY_VALUES, XYZ_NOTICE } from './sample_xyz.js'
import { returnedAll, secondLifeAll } from '../lca/circularity.js'
import { STATIC } from './api.js'

const NA = '–' // a cell that is empty by design, unlike missing data
const r2 = (v, dp = 2) => (v === null || v === undefined ? null : fmt(v, dp))
const rv = (c) => (c ? r2(c.value, c.dp) : null)
const splitLines = (text) => String(text ?? '').split('\n').map((x) => x.trim()).filter(Boolean)

const GLOSSARY = [
  ['kWh', 'Kilowatt-hour, active energy'], ['Lakh kWh/yr', 'One lakh (100,000) kilowatt-hours per year'], ['kVAh', 'Kilovolt-ampere-hour, apparent energy'], ['kVA', 'Kilovolt-ampere, apparent power'], ['kW', 'Kilowatt, active power'],
  ['kvar', 'Kilovolt-ampere reactive, reactive power'], ['PF', 'Power factor, kW / kVA'], ['A', 'Ampere, electric current'], ['V', 'Volt, electric potential'], ['V THD %', 'Total harmonic distortion of voltage'], ['I THD %', 'Total harmonic distortion of current'], ['°C', 'Degrees Celsius'],
  ['GCV', 'Gross calorific value'], ['TOE', 'Tonne of oil equivalent, 10 million kcal'], ['MJ', 'Megajoule'], ['Million kcal', 'One million kilocalories'], ['SCM', 'Standard cubic metre'], ['kL', 'Kilolitre'], ['MT', 'Metric tonne'],
  ['NG / RLNG', 'Natural gas / regasified liquefied natural gas'], ['FO / LSHS', 'Furnace oil / low sulphur heavy stock'], ['LPG', 'Liquefied petroleum gas'], ['SEC', 'Specific energy consumption'], ['EF', 'Emission factor'], ['tCO2e', 'Tonnes of carbon dioxide equivalent'],
  ['Scope 1 / 2 / 3', 'Direct emissions / purchased energy emissions / other value chain emissions'], ['CEA', 'Central Electricity Authority'], ['BEE', 'Bureau of Energy Efficiency'], ['ENCON', 'Energy conservation'], ['MEA', 'Mandatory energy audit'],
  ['Form 1', 'Annual energy consumption data'], ['Form 2', 'Energy saving measures recommended by the audit'], ['Form 3', 'Action taken on measures recommended by the previous audit'],
  ['LCA / LCI / LCIA', 'Life cycle assessment / inventory / impact assessment'], ['MFA', 'Material flow analysis'], ['GWP', 'Global warming potential'], ['9R', 'Circular economy strategies R0 Refuse to R9 Recover'],
  ['UL / LL', 'Upper limit / lower limit'], ['CGL / CCL / CRM', 'Continuous galvanizing line / colour coating line / cold rolling mill'], ['DG', 'Diesel generator'],
]
const CATEGORIES = [['Immediate / Short term', 'Operational or housekeeping actions, little or no investment, under 6 months'], ['Mid term', 'Equipment retrofits with moderate investment, 6 to 18 months'], ['Long term', 'Capital projects or technology change, over 18 months']]
const NINE_R_MEANING = [['R0 Refuse', 'Make the equipment or input unnecessary'], ['R1 Rethink', 'Use it more intensively or differently'], ['R2 Reduce', 'Use less energy and material'], ['R3 Reuse', 'Use again for the same purpose'], ['R4 Repair', 'Maintain and fix to keep in service'], ['R5 Refurbish', 'Restore and bring up to date'], ['R6 Remanufacture', 'Rebuild using parts of a discarded unit'], ['R7 Repurpose', 'Use for a different function'], ['R8 Recycle', 'Recover materials'], ['R9 Recover', 'Recover energy']]

function Figure({ title, spec, children, data }) {
  return (
    <figure className="fig">
      {children}
      <figcaption><b className="figno">{title}</b><small>Visual: {spec}</small></figcaption>
      {data && <Table head={data.head} rows={data.rows} caption="Backing data" />}
    </figure>
  )
}

const CHAPTERS = ['Introduction, Audit Framework and Schedule', 'Company Profile, Plant Capacity and Process Overview', 'Plant-wise and Month-wise Energy and Production', 'Carbon Footprint', 'Machine-wise and Line-wise Performance', 'Energy Conservation Measures', 'Machine Flows, Material Flow Analysis, Life Cycle Assessment and 9R', 'AI Recommendations', 'Conclusion']
const ANNEXURES = ['Enclosures', 'Calculation Sheets', 'Statutory Forms 1, 2 and 3', 'Logger Readings', 'Data Quality, Assumptions, Factors and Reconciliation', 'Report in the Uploaded Format']
const TOC = [['declaration', 'Declaration'], ['tables', 'List of Tables'], ['abbrev', 'Abbreviations, Nomenclature and Glossary'], ['exec', 'Executive Summary'],
  ...CHAPTERS.map((t, i) => [`ch${i + 1}`, `${i + 1}. ${t}`]), ...ANNEXURES.map((t, i) => [`annex-${'abcdef'[i]}`, `Annexure ${'ABCDEF'[i]}: ${t}`])]

const Section = ({ n, title, id, children }) => <section className="sec chapter" id={id}><h2>{n}. {title}</h2>{children}</section>
const Part = ({ title, id, children }) => <section className="sec chapter" id={id}><h2>{title}</h2>{children}</section>
const Ai = ({ children }) => <div className="prose"><span className="ai-tag">AI draft · auditor to verify</span>{children}</div>
const Prose = ({ text, empty = 'Run AI drafting to write this part.' }) => (text ? <Ai><p>{text}</p></Ai> : <p><Flag /> {empty}</p>)

// Tables are numbered in reading order, like figures, and collected into the List of Tables.
const tableKind = (kind) => ({ title, no, ...p }) => <Table caption={`${no ? `Table ${no}. ` : ''}${kind}: ${title}`} {...p} />
const Input = tableKind('Input data')
const Analysis = tableKind('Analysis (calculated)')
const Enclosure = tableKind('Enclosure')
const Ref = tableKind('Reference')
const EnconTable = ({ title, ...p }) => <Table caption={`ENCON Table 1. ${title}`} {...p} />
const ListOfTables = ({ items = [] }) => (items.length ? <ol className="toc">{items.map((t) => <li key={t}>{t}</li>)}</ol> : <p>No tables.</p>)
const KINDS = new Map([[Input, 'Input data'], [Analysis, 'Analysis (calculated)'], [Enclosure, 'Enclosure'], [Ref, 'Reference']])

function number(node, c) {
  if (!isValidElement(node)) return node
  if (node.type === Figure) return cloneElement(node, { title: `Figure ${++c.n}. ${node.props.title}` })
  if (node.type === EnconTable) { c.list.push(`ENCON Table 1. ${node.props.title}`); return node }
  if (KINDS.has(node.type)) { const no = ++c.t; c.list.push(`Table ${no}. ${KINDS.get(node.type)}: ${node.props.title}`); return cloneElement(node, { no }) }
  if (node.type === ListOfTables) return cloneElement(node, { items: c.known })
  if (!node.props.children) return node
  return cloneElement(node, undefined, ...Children.toArray(node.props.children).map((x) => number(x, c)))
}

export default function Report({ audit, result: r, role, ai, action, update, flush }) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [signer, setSigner] = useState('')
  const [aea, setAea] = useState('')
  const [designation, setDesignation] = useState('')
  const auditor = role === 'auditor'
  const draft = audit.ai
  const e = r.encon
  const c = energyCharts(audit, r)
  const second = secondLifeAll(audit.secondLife, audit.meta.fy)
  const back = returnedAll(audit.returns)
  const m = audit.meta
  const names = m.lines
  const issued = Boolean(audit.approval) && r.missing.length === 0
  const grid = r.sources.filter((s) => s.category === 'grid')
  const counted = r.sources.filter((s) => s.category !== 'captive')
  const remarks = (name) => draft?.machineRemarks?.find((x) => x.machine === name)
  const lineOf = (name) => audit.machines.find((x) => x.name === name)?.line
  const target = (x) => (x.equipment ? `${x.equipment}${lineOf(x.equipment) ? ` (${lineOf(x.equipment)})` : ''}` : null)

  const run = async (label, work) => {
    setBusy(label); setMessage('')
    try { await work() } catch (err) { setMessage(err.message) }
    setBusy('')
  }
  const exportPdf = () => run('pdf', async () => {
    if (STATIC) return print()
    await flush?.()
    const res = await fetch(new URL('../api/report.pdf', location.href))
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'The PDF could not be built. Use Print instead.')
    const url = URL.createObjectURL(await res.blob())
    const link = Object.assign(document.createElement('a'), { href: url, download: `energy-carbon-audit-${m.fy}.pdf` })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    setMessage('PDF downloaded (A4 landscape).')
  })
  const readTemplate = async (file) => {
    if (file.size > 5 * 1024 * 1024) throw new Error('File is larger than 5 MB')
    const type = file.name.split('.').pop().toLowerCase()
    let text = ''
    if (type === 'txt' || type === 'md') text = await file.text()
    else if (type === 'docx') text = (await (await import('mammoth')).default.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
    else if (type === 'xlsx') {
      const read = (await import('read-excel-file/browser')).default
      text = (await read(file)).map((s) => `Sheet: ${s.sheet}\n${s.data.map((row) => row.map((v) => v ?? '').join(' | ')).filter((row) => row.replace(/[| ]/g, '')).join('\n')}`).join('\n\n')
    } else if (type === 'pdf') {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
      try {
        const doc = await task.promise
        for (let n = 1; n <= doc.numPages; n++) text += (await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n'
      } finally { await task.destroy() }
    } else throw new Error('Use a .docx, .xlsx, .pdf, .txt or .md file')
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
    const unit = electrical ? 'kWh' : 'SCM'
    a.encon.push({ title: s.title, category: s.category, equipment: s.machine, existing: s.existing, proposed: s.proposed, elecKwh: electrical ? saving : '', thermalQty: electrical ? '' : saving, thermalUom: '', thermalGcv: '', thermalEf: '', elecRate: '', thermalRate: '', investment: '', issues: s.issues, status: 'draft', origin: 'AI estimate', basis: `AI estimate: ${pct} % × ${base === null ? VERIFY : fmt(base, 0)} ${unit}/yr (${s.machine}) = ${saving ? `${fmt(num(saving), 0)} ${unit}/yr` : VERIFY}. ${s.basis}` })
  })

  const MASTER = ['Sr. No.', 'Title', 'Target machine / equipment and line', 'Existing condition and root cause', 'Recommended action', 'Category', 'Annual elec. savings (kWh)', 'Annual elec. cost savings (Rs Lakh)', 'Annual thermal savings (qty and UOM)', 'Annual thermal cost savings (Rs Lakh)', 'Total energy savings (TOE/yr)', 'Total annual savings (Rs Lakh)', 'Investment (Rs Lakh)', 'Simple payback (months)', 'CO2 reduction (tCO2e/yr)', 'Implementation risks / constraints']
  const masterRows = [
    ...e.list.map((x, i) => [i + 1, x.title, target(x), x.existing, x.proposed, x.category, r2(x.elec, 0), rv(x.elecCost), x.thermal ? `${fmt(x.thermal)} ${x.uom}` : '0', rv(x.thermalCost), rv(x.toe), rv(x.savings), x.investment || null, rv(x.payback), rv(x.co2), x.issues]),
    [NA, 'Total', NA, NA, NA, NA, r2(e.elec, 0), rv(e.elecCost), e.thermalText, rv(e.thermalCost), rv(e.toe), rv(e.savings), rv(e.investment), rv(e.payback), rv(e.co2), NA],
  ]
  const monthHead = ['Month', 'Electricity (kWh)', 'Gas consumed (SCM)', 'Gas (Million kcal)', 'Elec. + gas (Million kcal)', 'Diesel (L)', 'LPG (kg)', ...names.map((x) => `${x} (MT)`)]
  const cols = r.months.columns
  const monthRows = [
    ...r.months.rows.map((x) => [x.month, r2(num(x.kwh), 0), r2(num(x.gas), 0), r2(x.gasMkcal.value, 1), r2(x.energy.value, 1), r2(num(x.diesel), 0), r2(num(x.lpg), 0), r2(num(x.l1), 0), r2(num(x.l2), 0), r2(num(x.l3), 0)]),
    ...[['Total (12 months)', 'total'], ['Monthly average (total ÷ 12)', 'average'], ['Minimum', 'min'], ['Maximum', 'max']].map(([label, k]) => [label, ...['kwh', 'gas', 'gasMkcal', 'energy', 'diesel', 'lpg', 'l1', 'l2', 'l3'].map((x) => r2(cols[x][k], 1))]),
  ]
  const sourceHead = ['Energy source', 'Unit', 'Where the quantity comes from', 'Quantity consumed', 'GCV (kcal/unit)', 'Million kcal/yr', 'TOE/yr', 'CO2 EF', 'EF unit', 'Total tCO2e']
  const sourceRows = [...r.sources.map((s) => [s.name, s.unit, s.origin, r2(s.quantity, 0), s.gcv, rv(s.mkcal), rv(s.toe), s.category === 'captive' ? 'under fuel' : s.ef, `kg CO2e/${s.unit}`, rv(s.co2)]),
    ['Total (captive generation excluded)', NA, NA, NA, NA, rv(r.mkcal), rv(r.toe), NA, NA, rv(r.emissions)]]
  const pct = (v, of) => (v === null || !of ? null : `${fmt((v / of) * 100, 1)} %`)
  const form1 = (list) => list.map((s) => [s.name, s.unit, s.gcv, r2(s.quantity, 0), s.qtyPower, s.qtyProcess || (s.quantity === null ? null : r2(s.quantity - (num(s.qtyPower) ?? 0) - (num(s.qtyRaw) ?? 0), 0)), s.qtyRaw, rv(s.mkcal), rv(s.toe), rv(s.cost)])
  const readings = audit.pm.readings
  const times = readings.map((x) => x.time)
  const after = r.emissions.value === null || e.co2.value === null ? null : r.emissions.value - e.co2.value
  const logRows = [['Power (kW)', 'kw'], ['Power factor', 'pf'], ['Voltage THD (%)', 'vthd'], ['Current THD (%)', 'ithd'], ['Current (A)', 'current'], ['Voltage (V)', 'voltage']].map(([label, k]) => [label, r2(r.pm.logged[k].average), r2(r.pm.logged[k].max), r2(r.pm.logged[k].min)])
  const factorRows = [
    ...r.sources.map((s) => [s.name, `GCV ${s.gcv || ''} kcal/${s.unit}`, s.category === 'captive' ? 'under fuel' : `${s.ef ?? ''} kg CO2e/${s.unit}`, s.efNote, s.rate && `Rs ${s.rate}/${s.unit}`, s.status === 'Verified' ? 'Verified' : DEFAULT_NOTE]),
    ...r.scope3Rows.map((s) => [s.activity, NA, `${s.ef} kg CO2e/${s.unit}`, s.source, NA, s.status === 'Verified' ? 'Verified' : DEFAULT_NOTE]),
  ]
  const constants = [['1 kWh', '860 kcal', 'Conversion'], ['1 TOE', '10 Million kcal', 'Conversion'], ['1 Million kcal', '4,186.8 MJ', 'Conversion'], [`Grid factor FY ${m.fy}`, `${GRID_EF[m.fy]?.[0] ?? ''} kg CO2/kWh`, `${GRID_EF[m.fy]?.[1] ?? ''}; ${DEFAULT_NOTE}`], ['CO loss constant (indirect method)', '5,654 kcal/kg C', DEFAULT_NOTE]]

  // Formula cards are not printed in the chapters. Each one is registered here and printed once, numbered, in Annexure B.
  const sheets = []
  const calcRef = (items, title = 'Worked calculations') => {
    const list = items.filter(Boolean)
    if (!list.length) return null
    const id = `B-${sheets.length + 1}`
    sheets.push({ id, title, items: list })
    return <p className="calc-ref" key={id}>Worked calculations: calculation sheet {id} in Annexure B ({title}).</p>
  }
  const hasAi = Boolean(draft && Object.keys(draft).length)
  const findings = keyFindings(audit, r)
  const split = splitLine(r.energySplit)

  const cover = (
    <section className="sec cover" id="cover">
      <p className="kicker">Karbon Shunya</p><h1>{m.title}</h1>
      {m.sample && <p className="sample-mark">{SAMPLE_NOTICE}</p>}
      <h3>Document control</h3>
      <Table head={['Item', 'Detail']} rows={[['Client', m.client], ['Plant location', m.location || VERIFY], ['Audit period / FY', m.fy], ['Prepared by', 'Karbon Shunya Audit Team'], ['Report reference', m.reportRef], ['Version', m.version], ['Date', m.date], ['Status', issued ? `Issued · signed off by ${audit.approval.by} on ${audit.approval.at.slice(0, 10)}` : 'Draft']]} />
    </section>
  )

  const declaration = (
    <section className="sec chapter" id="declaration">
      <h2>Declaration</h2>
      <p>This energy and carbon audit report covers {m.client}, {m.location || VERIFY}, for FY {m.fy}. It is based on the data supplied by the plant and on the measurements and observations made during the audit.</p>
      <p>Every calculated figure comes from a formula in code, not from the AI. The formulas and the numbers put into them are in the numbered calculation sheets in Annexure B. A value marked <Flag /> has not been confirmed yet. Scope 3 values and factors marked DUMMY / estimate are standard defaults that the auditor must verify with site or supplier data.</p>
      <p>{audit.approval ? `Approved electronically by ${audit.approval.by}${audit.approval.aea ? ` (${audit.approval.aea})` : ''} on ${audit.approval.at.slice(0, 10)}.` : 'This version has not been approved by the accredited energy auditor yet.'} The printed copy is signed by hand in Annexure C.</p>
    </section>
  )

  const toc = (
    <section className="sec chapter" id="toc">
      <h2>Table of Contents</h2>
      <ol className="toc">{TOC.map(([id, label]) => <li key={id}><a href={`#${id}`} onClick={(ev) => { ev.preventDefault(); document.getElementById(id)?.scrollIntoView() }}>{label}</a></li>)}</ol>
    </section>
  )

  const tablesList = (
    <section className="sec chapter" id="tables"><h2>List of Tables</h2><ListOfTables /></section>
  )

  const abbreviations = (
    <section className="sec chapter" id="abbrev"><h2>Abbreviations, Nomenclature and Glossary</h2><Ref title="abbreviations" head={['Term', 'Meaning']} rows={GLOSSARY} /></section>
  )

  const exec = (
    <Part id="exec" title="Executive Summary">
      <h3>Report at a glance</h3>
      <Analysis title="headline indicators (Scope 3 is a separate estimate and is not added to Scope 1 + 2)" head={['Indicator', 'Value', 'Unit', 'Note']} rows={[
        [`Total energy consumed (grid electricity + fuels burnt), FY ${m.fy}`, rv(r.mkcal), 'Million kcal', split], [`Total energy consumed (grid electricity + fuels burnt), FY ${m.fy}`, rv(r.toe), 'TOE', ENERGY_NOTE],
        ['Scope 1', rv(r.scope1), 'tCO2e', NA], ['Scope 2 (location-based)', rv(r.scope2), 'tCO2e', NA], ['Scope 1 + Scope 2', rv(r.emissions), 'tCO2e', NA],
        ['Scope 3 (estimate, value chain)', rv(r.scope3), 'tCO2e', 'DUMMY / estimate, shown separately'],
        ['Baseline SEC', audit.company.baselineSec, 'TOE/MT', NA], ['Current SEC', rv(r.sec.toe), 'TOE/MT', NA], ['SEC change against baseline', rv(r.baselineSec), '%', NA], ['Total energy cost', rv(r.cost), 'Rs Lakh', NA],
        ['Recommended ENCON savings (accepted)', rv(e.savings), 'Rs Lakh/yr', NA], ['Investment', rv(e.investment), 'Rs Lakh', NA], ['Investment-weighted payback', rv(e.payback), 'months', NA], ['CO2 reduction', rv(e.co2), 'tCO2e/yr', NA],
      ]} />
      {calcRef([r.mkcal, r.toe, r.scope1, r.scope2, r.emissions, r.scope3, r.sec.toe, r.baselineSec, r.cost, e.savings, e.investment, e.payback], 'Executive summary indicators')}
      <h3>Key findings</h3>
      {findings.length ? <ol className="findings">{findings.map((f) => <li key={f}>{f}</li>)}</ol> : <p><Flag /> No finding can be written until data is entered.</p>}
      <h3>Top performance gaps</h3>
      {r.gaps.length ? <ul>{r.gaps.map((g) => <li key={g}>{g}</li>)}</ul> : <p>No gap is shown by the current inputs.</p>}
      <div className="newpage">
        <h3>Summary of energy conservation measures</h3>
        <EnconTable title="master summary of accepted ENCON measures" wide head={MASTER} rows={masterRows} />
      </div>
    </Part>
  )

  const ch1 = (
    <Section n="1" id="ch1" title={CHAPTERS[0]}>
      <h3>1.1 Objectives</h3><ol>{splitLines(audit.framework.objectives).map((o) => <li key={o}>{o}</li>)}</ol>
      <h3>1.2 Deliverables</h3><ol type="i">{splitLines(audit.framework.deliverables).map((o) => <li key={o}>{o}</li>)}</ol>
      <h3>1.3 Implementation horizons</h3><Ref title="implementation horizons" head={['Horizon', 'Definition']} rows={CATEGORIES} />
      <h3>1.4 Audit activity schedule</h3><Input title="schedule" head={['Date', 'Time', 'Activity']} rows={audit.schedule.map((s) => [s.date, s.time, s.activity])} />
      <h3>1.5 Measuring instruments</h3><Input title="instruments" head={['Instrument', 'Parameter', 'Make / model', 'Range', 'Accuracy', 'Calibration validity']} rows={audit.instruments.map((s) => [s.name, s.parameter, s.make, s.range, s.accuracy, s.calibration])} />
    </Section>
  )

  const ch2 = (
    <Section n="2" id="ch2" title={CHAPTERS[1]}>
      <h3>2.1 Company and plant profile</h3>
      <Input title="profile and capacity" head={['Item', 'Value']} rows={[['Company', m.client], ['Year established', audit.company.established || VERIFY], ['Rated capacity (MT/yr)', audit.company.rated], ['Actual output (MT/yr)', audit.company.output], ['Capacity utilisation (%)', rv(r.utilisation)], ['Other company plants', audit.company.otherPlants || VERIFY], ['Other industrial sectors (including non-coil)', audit.company.otherSectors || VERIFY]]} />
      {calcRef([r.utilisation], 'Capacity utilisation')}
      <h3>2.2 Processes in order, with auxiliary units</h3>
      {audit.processes.map((p, i) => <div key={i}><h4>{i + 1}. {p.name}{p.auxiliary === 'Yes' && ' (auxiliary)'}</h4><p>{p.description}</p></div>)}
      <h3>2.3 Material flow balance</h3>
      <Analysis title="Unaccounted = Input − Output − Waste" head={['Stage', 'Input', 'Input (MT)', 'Output', 'Output (MT)', 'Waste / scrap (MT)', 'Unaccounted: calculation (MT)']} rows={audit.processes.filter((p) => p.auxiliary !== 'Yes').map((p) => {
        const b = balance(p)
        return [p.name, p.input, r2(b.input, 0), p.output, r2(b.output, 0), r2(b.waste, 0), b.unaccounted === null ? null : `${fmt(b.input)} − ${fmt(b.output)} − ${fmt(b.waste)} = ${fmt(b.unaccounted)}`]
      })} />
      <h3>2.4 End-to-end product flow</h3>
      <Figure title="End-to-end product flow with material, utility and auxiliary units" spec="Block flow diagram, left to right; amber arrows utilities, red arrows scrap; data in the material flow balance table in 2.3"><ProductFlow audit={audit} result={r} /></Figure>
    </Section>
  )

  const ch3 = (
    <Section n="3" id="ch3" title={CHAPTERS[2]}>
      <h3>3.1 Annual energy and carbon summary</h3>
      <p><b>Total energy consumed (grid electricity + fuels burnt), FY {m.fy}:</b> {rv(r.mkcal) ?? VERIFY} Million kcal ({rv(r.toe) ?? VERIFY} TOE){split && `: ${split}`}. {ENERGY_NOTE}</p>
      <Analysis title="Million kcal = Qty × GCV / 1,000,000; TOE = Million kcal / 10" head={sourceHead} rows={sourceRows} />
      {calcRef(r.sources.flatMap((s) => [s.mkcal, s.toe, s.co2]), 'Energy and emissions by source')}
      <Figure title="Energy share by source (TOE)" spec="Pie chart" data={{ head: ['Source', 'TOE/yr', 'Share'], rows: counted.map((s) => [s.name, rv(s.toe), pct(s.toe.value, r.toe.value)]) }}>{c.share}</Figure>
      <Figure title="Energy by source" spec="Bar chart, TOE per year" data={{ head: ['Source', 'TOE/yr'], rows: counted.map((s) => [s.name, rv(s.toe)]) }}>{c.toe}</Figure>
      <h3>3.2 Month-wise energy and production (April to March)</h3>
      <Analysis title="monthly data with total, average, minimum and maximum" head={monthHead} rows={monthRows} />
      <p className="muted">Production = good output produced by the line in that month. Gas (Million kcal) = gas (SCM) × GCV (kcal/SCM) / 1,000,000. Electricity and gas (Million kcal) = kWh × 860 / 1,000,000 + gas Million kcal. {cols.kwh.count < 12 && <><Flag /> Only {cols.kwh.count} of 12 months of electricity are entered.</>}</p>
      {r.months.warnings.map((w) => <p key={`${w.month}${w.line}`}><Flag /> {w.text}</p>)}
      {calcRef(r.months.rows.flatMap((x) => [x.gasMkcal, x.energy]), 'Monthly energy')}
      <Figure title="Production against electricity and gas" spec="Multi-series line chart; data in the month-wise table in 3.2">{c.monthly}</Figure>
    </Section>
  )

  const ch4 = (
    <Section n="4" id="ch4" title={CHAPTERS[3]}>
      <h3>4.1 Scope 1: direct fuel combustion</h3>
      <Analysis title="tCO2e = units × EF / 1000; kcal = units × GCV" head={['Fuel', 'Units', 'Unit', 'EF (kg CO2e/unit)', 'tCO2e', 'GCV (kcal/unit)', 'kcal']} rows={r.sources.filter((s) => s.scope === 1).map((s) => [s.name, r2(s.quantity, 0), s.unit, s.ef, rv(s.co2), s.gcv, s.mkcal.value === null ? null : fmt(s.mkcal.value * 1e6, 0)])} />
      {calcRef(r.sources.filter((s) => s.scope === 1).flatMap((s) => [s.mkcal, s.co2]).concat(r.scope1), 'Scope 1')}
      <h3>4.2 Scope 2: purchased electricity</h3>
      <Analysis title="what each data set can show" head={['Data used', 'What it gives', 'What it cannot give']} rows={[
        ['Utility bill only', 'Total kWh, kVAh, demand and total Scope 2 CO2', 'When or where energy is used; idle running; harmonics'],
        ['Bill with sub-meter and logger data', 'Load profile, PF, THD, peaks, idle running, capacitor need, targeted fixes', 'Periods and feeders that were not logged'],
      ]} />
      <p>Scope 2 uses active energy (kWh), not apparent energy (kVAh). CEA grid factors: 0.675 kg CO2/kWh for FY 2025-26 (v22.0) and 0.710 for FY 2024-25 (v21.0). {DEFAULT_NOTE}.</p>
      <Input title="billing and electrical data" head={['Input', 'Value', 'Unit']} rows={[['Active energy', r2(grid[0]?.quantity, 0), 'kWh'], ['Financial year', m.fy, NA], ['Power factor', audit.power.pfOld, NA], ['Contract / maximum demand', audit.power.demand, 'kVA'], ['Solar / green power', audit.power.solar, 'kWh/yr'], ['Production', audit.company.output, 'MT'], ['Grid emission factor', grid[0]?.ef, `kg CO2/kWh (${grid[0]?.efNote ?? VERIFY})`]]} />
      <Analysis title="logger statistics" head={['Parameter', 'Mean', 'Peak / maximum', 'Minimum']} rows={logRows} />
      {calcRef([...grid.map((s) => s.co2), r.sec.intensity, e.co2, r.pm.kwh, ...Object.values(r.power)], 'Scope 2, power factor and logger')}
      <Figure title="Monthly Scope 2 emissions" spec="Bar chart, tCO2; data in the table below the chart" data={{ head: ['Month', 'kWh', 'tCO2'], rows: r.months.rows.map((x) => [x.month, r2(num(x.kwh), 0), rv(x.co2)]) }}>{c.scope2}</Figure>
      {calcRef(r.months.rows.map((x) => x.co2), 'Monthly Scope 2')}
      <Figure title="Active power and current profile" spec="Two-axis line chart; data in Annexure D">{lines(times, [['Active power (kW)', readings.map((x) => num(x.kw)), 'kW'], ['Current (A)', readings.map((x) => num(x.current)), 'A']], 'Power and current profile')}</Figure>
      <Figure title="Power factor and THD trend" spec="Two-axis line chart; data in Annexure D">{lines(times, [['PF', readings.map((x) => num(x.pf)), 'PF'], ['V THD %', readings.map((x) => num(x.vthd)), '%'], ['I THD %', readings.map((x) => num(x.ithd)), '%']], 'Power factor and THD trend')}</Figure>
      <Figure title="Voltage and current profile" spec="Two-axis line chart; data in Annexure D">{lines(times, [['Voltage (V)', readings.map((x) => num(x.voltage)), 'V'], ['Current (A)', readings.map((x) => num(x.current)), 'A']], 'Voltage and current profile')}</Figure>
      <h3>4.3 Scope 1 + Scope 2 against baseline</h3>
      <Analysis title="Scope 1 + Scope 2 by source (Scope 3 is not included)" head={['Source', 'Scope', 'tCO2e', 'Share of Scope 1 + 2']} rows={[...counted.filter((s) => s.scope === 1 || s.scope === 2).map((s) => [s.name, s.scope, rv(s.co2), pct(s.co2.value, r.emissions.value)]), ['Total Scope 1', 1, rv(r.scope1), pct(r.scope1.value, r.emissions.value)], ['Total Scope 2', 2, rv(r.scope2), pct(r.scope2.value, r.emissions.value)], ['Scope 1 + 2', '1 + 2', rv(r.emissions), NA], ['Historical baseline (Scope 1 + 2)', NA, audit.company.baseline, NA]]} />
      <Figure title="Emissions by scope" spec="Bar chart, tCO2e per year, Scope 1 and Scope 2; data in the table above">{c.scopes}</Figure>
      {calcRef([r.scope1, r.scope2, r.emissions, r.baseline], 'Scope 1 + Scope 2 and baseline')}
      <h3>4.4 Scope 3 (estimate, value chain) <span className="tag-dummy">DUMMY / estimate</span></h3>
      <p>Scope 3 is shown on its own and is not added to Scope 1 + Scope 2. The quantities come from the audit. The factors are standard defaults until the auditor verifies them with site or supplier data.</p>
      <Analysis title="Scope 3 by part (estimate)" head={['Part', 'tCO2e', 'Share of Scope 3', 'Status']} rows={[...Object.entries(r.scope3Split).map(([k, v]) => [k, r2(v), pct(v, r.scope3.value), 'DUMMY / estimate']), ['Total Scope 3', rv(r.scope3), NA, 'DUMMY / estimate']]} />
      <Analysis title="Scope 3 activities, factors and sources; tCO2e = activity × EF / 1000" head={['Part', 'Activity', 'Quantity', 'Unit', 'Factor (kg CO2e/unit)', 'Factor source', 'tCO2e', 'Status']} rows={r.scope3Rows.map((s) => [s.category, s.activity, r2(num(s.quantity), 0), s.unit, s.ef, s.source, rv(s.co2), s.estimate ? 'DUMMY / estimate' : 'Verified'])} />
      {calcRef([...r.scope3Rows.map((s) => s.co2), r.scope3], 'Scope 3 (estimate)')}
      <Figure title="Scope 3 by GHG Protocol category (estimate)" spec="Bar chart, tCO2e; categories as in the table above">{bars(Object.keys(r.byCategory).map((k) => `Cat. ${k.split(' ')[0]}`), [['Scope 3 (tCO2e)', Object.values(r.byCategory)]], 'tCO2e', 'Scope 3 by category')}</Figure>
    </Section>
  )

  const ch5 = (
    <Section n="5" id="ch5" title={CHAPTERS[4]}>
      <h3>5.1 Machine consumption and analytics</h3>
      <Analysis title="machine energy" head={['Machine', 'Line', 'kWh/yr', 'Gas (SCM/yr)', 'Million kcal', 'Share %']} rows={[...r.machines.map((x) => [x.name, x.line, r2(num(x.kwh), 0), r2(num(x.gas), 0), rv(x.energy), rv(x.share)]), ['Combined', NA, NA, NA, rv(r.machineTotal), r.machineTotal.value === null ? null : '100']]} />
      {calcRef(r.machines.flatMap((x) => [x.energy, x.share]).concat(r.machineTotal), 'Machine energy')}
      <Figure title="Machine share of energy" spec="Pie chart; data in the machine energy table in 5.1">{c.machineShare}</Figure>
      <Figure title="Machine energy, highest consumer in red" spec="Bar chart, Million kcal; legend Red: Highest-Consuming Machine, Green: Other Machines; data in the machine energy table in 5.1">{c.machineBars}</Figure>
      <h3>5.2 Line data and specific energy consumption</h3>
      <Analysis title="line-wise SEC" head={['Line', 'Annual production (MT)', 'Electrical SEC (kWh/MT)', 'Thermal SEC (kcal/kg)']} rows={r.lineSec.map((l) => [l.name, r2(l.production, 0), rv(l.electrical), rv(l.thermal)])} />
      {calcRef([...r.lineSec.flatMap((l) => [l.electrical, l.thermal]), ...Object.values(r.sec)], 'Line and plant specific energy consumption')}
      <Figure title="Electrical SEC by line" spec="Bar chart, kWh per MT; data in the line-wise SEC table in 5.2">{c.lineSec}</Figure>
      <h3>5.3 {audit.oven.name || 'Oven'}: indirect method</h3>
      <Input title="fuel, flue gas and air analysis" head={['Parameter', 'Value']} rows={[['Carbon %', 'c'], ['Hydrogen %', 'h'], ['Oxygen %', 'o'], ['Sulphur %', 's'], ['Moisture %', 'moisture'], ['GCV (kcal/kg)', 'gcv'], ['Flue O2 %', 'o2'], ['Flue CO %', 'co'], ['Flue CO2 %', 'co2'], ['Flue temperature (°C)', 'flueT'], ['Ambient temperature (°C)', 'ambT'], ['Humidity (kg/kg)', 'humidity'], ['Benchmark efficiency %', 'benchmark']].map(([label, k]) => [label, audit.oven[k]])} />
      <Analysis title="heat loss breakdown" head={['Loss', '%']} rows={[...r.oven.losses.map((x) => [x.label, rv(x)]), ['Total losses', rv(r.oven.lossTotal)], ['Efficiency', rv(r.oven.efficiency)], ['Gap to benchmark (points)', rv(r.oven.gap)]]} />
      {calcRef([r.oven.theoretical, r.oven.excess, r.oven.actual, r.oven.gas, ...r.oven.losses, r.oven.lossTotal, r.oven.efficiency, r.oven.gap], 'Oven indirect method')}
      <h3>5.4 Motor loading study</h3>
      <p>Electrical loading (simple) = active kW / rated kW × 100. Motor load (BEE method) first divides the rated output kW by the motor efficiency to get the full-load input, then divides the active kW by that. The nameplate kW is output power, so the simple figure overstates the load. The remark follows the BEE method when efficiency is given. Below 70 % is Under Loading, 70 to 85 % Sufficient Loading, above 85 % Optimal or High Loading.</p>
      <Analysis title="motor loading" head={['Motor', 'Rated (kW)', 'Active (kW)', 'Motor efficiency %', 'Electrical loading % (simple)', 'Motor load % (BEE method)', 'Loading remark']} rows={r.motors.map((x) => [x.name, x.rated, x.active, x.efficiency, rv(x.loading), rv(x.bee), x.remark])} />
      <ul>{r.motors.map((x) => <li key={x.name}><b>{x.name}</b>: {motorWorked(x).join('; ')}</li>)}</ul>
      {calcRef(r.motors.flatMap((x) => [x.loading, x.fullLoad, x.bee].filter(Boolean)), 'Motor loading')}
      <h3>5.5 Predictive maintenance: current against time</h3>
      <Input title="logging window and limits" head={['Machine', 'Duration (h)', 'UL (A)', 'LL (A)', 'Readings outside limits']} rows={[[audit.pm.machine, audit.pm.hours, audit.pm.ul, audit.pm.ll, r.pm.breaches.length]]} />
      <Figure title="Current against time with upper and lower limits" spec="Line chart; dashed limit lines; breaches marked in red; data in Annexure D">{currentChart(audit, r.pm)}</Figure>
      <Analysis title="anomaly diagnostics" head={['Time', 'Current (A)', 'Breach', 'Likely root causes (to verify)', 'Maintenance actions']} rows={r.pm.breaches.map((b) => { const a = draft?.anomalies?.find((x) => x.time === b.time); return [b.time, b.current, b.flag, a?.rootCauses || VERIFY, a?.actions || VERIFY] })} />
      <Figure title="Anomaly and performance diagnostic flowchart" spec="Decision flowchart"><DiagnosticFlow audit={audit} result={r} /></Figure>
      <h3>5.6 Machine-by-machine remarks from the data</h3>
      {r.machines.map((x, i) => (
        <div key={i} className="sheet"><h4>{x.name} ({x.line})</h4>
          <Table head={['Aspect', 'Remark']} rows={[['Current performance', `${rv(x.energy) ?? VERIFY} Million kcal/yr, ${rv(x.share) ?? VERIFY} % of listed machines.`], ['Accepted measures', x.lca.measures.length ? x.lca.measures.join('; ') : NA]]} /></div>
      ))}
    </Section>
  )

  const ch6 = (
    <Section n="6" id="ch6" title={CHAPTERS[5]}>
      <h3>6.1 ENCON proposal sheets</h3>
      {e.list.map((x, i) => (
        <div key={i} className="sheet">
          <h4>ENCON {i + 1}: {x.title}</h4>
          <Table head={['Item', 'Detail']} rows={[['Category', x.category], ['Target machine / line', target(x)], ['Existing system and losses', x.existing], ['Proposed system', x.proposed], ['Electrical saving (kWh/yr)', r2(x.elec, 0)], ['Thermal saving', `${fmt(x.thermal)} ${x.uom}/yr`], ['Annual cost saving (Rs Lakh)', rv(x.savings)], ['CO2 reduction (tCO2e/yr)', rv(x.co2)], ['Investment (Rs Lakh)', x.investment], ['Simple payback (months)', rv(x.payback)], ['Implementation issues', x.issues], ['Basis of saving estimate', x.basis || x.origin || 'Entered by user']]} />
          {calcRef([x.elecCost, x.thermalCost, x.savings, x.toe, x.co2, x.payback], `ENCON ${i + 1}`)}
        </div>
      ))}
      {!e.list.length && <p>No accepted measures.</p>}
      <h3>6.2 Emissions before and after accepted measures</h3>
      <Figure title="Annual emissions before and after accepted measures" spec="Bar chart, Scope 1 + 2 tCO2e" data={{ head: ['Case', 'tCO2e/yr'], rows: [['Before', rv(r.emissions)], ['After', r2(after)]] }}>
        {bars(['Before', 'After'], [['tCO2e per year', [r.emissions.value, after]]], 'tCO2e', 'Emissions before and after')}
      </Figure>
      <h3>6.3 Prioritisation and implementation roadmap</h3>
      <Figure title="ENCON prioritisation and implementation roadmap" spec="Three-column flowchart by horizon, ordered by payback" data={{ head: ['Measure', 'Horizon', 'Payback (months)'], rows: e.list.map((x) => [x.title, x.category, rv(x.payback)]) }}><Roadmap result={r} /></Figure>
      <h3>6.4 Action taken on measures from the previous audit</h3>
      <Analysis title="previous measures (full detail in Form 3, Annexure C)" head={['Measure', 'Recommended in FY', 'Action taken', 'Estimated saving (Rs Lakh/yr)', 'Achieved saving (Rs Lakh/yr)', 'Realisation %']} rows={r.previous.map((p) => [p.measure, p.year, p.status, p.estSaving, rv(p.achieved), rv(p.realisation)])} />
    </Section>
  )

  const ch7 = (
    <Section n="7" id="ch7" title={CHAPTERS[6]}>
      <h3>7.1 Machine-wise energy and loss flow</h3>
      {r.machines.map((x, i) => <Figure key={i} title={`Energy and loss flow: ${x.name}`} spec="Flow diagram, Million kcal per year; losses shown only where a heat balance was measured"><EnergyLossFlow machine={x} audit={audit} result={r} /></Figure>)}
      <h3>7.2 Material flow analysis and mass balance</h3>
      <Analysis title="In − Output − Waste = Unaccounted" head={['Machine', 'Line', 'Material in (MT)', 'Good output (MT)', 'Waste (MT)', 'Unaccounted (MT)', 'Unaccounted (%)']} rows={r.machines.filter((x) => x.mfa).map((x) => [x.name, x.line, r2(num(x.mfaIn), 0), r2(num(x.mfaOut), 0), r2(num(x.mfaWaste), 0), rv(x.mfa.unaccounted), rv(x.mfa.closure)])} />
      {calcRef(r.machines.filter((x) => x.mfa).flatMap((x) => [x.mfa.unaccounted, x.mfa.closure]), 'Material flow')}
      {r.machines.filter((x) => x.mfa).map((x, i) => <Figure key={i} title={`Material flow: ${x.name}`} spec="Mass flow diagram, MT per year"><MassFlow machine={x} /></Figure>)}
      <h3>7.3 Plant-level carbon intensity (gate-to-gate): goal, scope and boundary</h3>
      <Input title="LCA definition" head={['Element', 'Definition']} rows={[['Goal', audit.lca.goal], ['Scope', audit.lca.scope], ['System boundary', audit.lca.boundary], ['Functional unit', audit.lca.unit]]} />
      <Figure title="LCA system boundary" spec="Boundary diagram; dashed rectangle is the gate-to-gate boundary"><LcaBoundary audit={audit} result={r} /></Figure>
      <Analysis title="life cycle inventory per functional unit" head={['Input', 'Per MT finished product', 'Unit']} rows={r.lca.inventory.map((x) => [x.label, rv(x), x.unit])} />
      <Analysis title="plant impact assessment" head={['Category', 'Result', 'Unit']} rows={[['Global warming potential', rv(r.lca.gwp), 'kg CO2e/MT'], ['Cumulative energy demand (site)', rv(r.lca.ced), 'MJ/MT'], ['Largest emission hotspot', r.lca.hotspot, NA]]} />
      {calcRef([...r.lca.inventory, r.lca.gwp, r.lca.ced], 'Plant life cycle inventory and impact')}
      <p className="muted">Plant Scope 1 + Scope 2 is shown first. Emissions from purchased materials and inbound freight are Scope 3 estimates (DUMMY / estimate), shown separately in 4.4 and not added to it.</p>
      <h3>7.4 Machine hotspots per tonne, before and after accepted measures</h3>
      <Analysis title="life cycle impact by machine" head={['Machine', 'Basis', 'Million kcal/MT', 'TOE/MT', 'MJ/MT', 'tCO2e/MT', 'kg CO2e/MT before', 'kg CO2e/MT after', 'Measures applied']} rows={r.machines.map((x) => [x.name, x.lca.basis, rv(x.lca.energy), rv(x.lca.toe), rv(x.lca.mj), rv(x.lca.tco2), rv(x.lca.kg), rv(x.lca.after), x.lca.measures.join('; ') || NA])} />
      {calcRef(r.machines.flatMap((x) => [x.co2, x.lca.energy, x.lca.toe, x.lca.mj, x.lca.tco2, x.lca.kg, x.lca.after]), 'Machine hotspots')}
      <Figure title="Machine footprint before and after accepted measures" spec="Grouped bar chart, kg CO2e per MT; data in the table above">{bars(r.machines.map((x) => x.name), [['Before', r.machines.map((x) => x.lca.kg.value)], ['After accepted measures', r.machines.map((x) => x.lca.after.value)]], 'kg CO2e/MT', 'Machine footprint before and after', { colors: ['#8a958f', '#157a52'] })}</Figure>
      <h3>7.5 Life cycle stage and 9R circular economy assessment</h3>
      <Analysis title="machine life cycle and 9R" head={['Machine', 'Life cycle stage', '9R strategy chosen']} rows={r.machines.map((x) => [x.name, x.lifeStage || VERIFY, x.nineR || VERIFY])} />
      <Ref title="9R strategies" head={['Strategy', 'Meaning']} rows={NINE_R_MEANING} />
      <h3>7.6 Machine second life</h3>
      <Input title="machines being replaced, under-used or spare" head={['Machine', 'Condition', 'Status', 'Rated kW', 'Load %', 'Hours/yr', 'Old eff. %', 'New eff. %', 'Embodied kg CO2e', 'Embodied source']} rows={audit.secondLife.map((x) => [x.name, x.condition, x.status, x.rated, x.load, x.hours, x.oldEff, x.newEff, x.embodied, x.embodiedSource || VERIFY])} />
      <Analysis title="reuse, resell or recycle decision" head={['Machine', 'Recommendation', 'Rule used', 'Extra kWh/yr', 'Extra tCO2e/yr', 'Carbon avoided (tCO2e)', 'Break-even hours/yr']} rows={[...second.list.map((x) => [x.row.name, x.recommendation || VERIFY, x.rule || NA, rv(x.extraKwh), rv(x.extraCo2), rv(x.avoided), rv(x.breakEven)]), ['Total', '', '', r2(second.extraKwh, 1), r2(second.extraCo2, 3), r2(second.avoided, 3), '']]} />
      {calcRef(second.list.flatMap((x) => [x.outputKw, x.extraKwh, x.extraCo2, x.breakEven, x.avoided]), 'Machine second life')}
      <h3>7.7 Returned material and recycled content</h3>
      <Analysis title="returned material by material" head={['Material', 'Total input (t)', 'Returned (t)', 'Returned from', 'How used', 'Evidence', 'Virgin (t)', 'Emissions (tCO2e)', 'All-virgin (tCO2e)', 'Avoided (tCO2e)', 'Recycled content (%)', 'Status']} rows={back.map((x) => [x.row.material, x.row.total, x.row.returned, x.row.from, x.row.use, x.row.evidence || VERIFY, rv(x.virgin), rv(x.emissions), rv(x.allVirgin), rv(x.avoided), rv(x.content), x.note || 'Counted'])} />
      {calcRef(back.filter((x) => x.counts).flatMap((x) => [x.virgin, x.emissions, x.allVirgin, x.avoided, x.content]), 'Returned material')}
    </Section>
  )

  const ch8 = (
    <Section n="8" id="ch8" title={CHAPTERS[7]}>
      {!hasAi ? <p>AI recommendations not generated for this version of the report.</p> : (
        <>
          <p className="muted">Everything in this chapter was drafted by the AI from the calculated facts. Numbers are checked against the calculations; the auditor must verify the text.</p>
          {draft.executiveSummary && <><h3>8.1 Summary</h3><Prose text={draft.executiveSummary} /></>}
          {draft.performanceGaps?.length > 0 && <><h3>8.2 Performance gaps</h3><Ai><ul>{draft.performanceGaps.map((g, i) => <li key={i}>{g}</li>)}</ul></Ai></>}
          {draft.processOverviews?.length > 0 && <><h3>8.3 Process overviews</h3>{draft.processOverviews.map((o, i) => <div key={i}><h4>{o.name}</h4><Prose text={o.overview} /></div>)}</>}
          <h3>8.4 Machine-by-machine remarks</h3>
          {r.machines.map((x, i) => {
            const note = remarks(x.name)
            return note ? <div key={i} className="sheet"><h4>{x.name} ({x.line})</h4><Ai><Table head={['Aspect', 'Remark']} rows={[['Current performance and gap diagnosis', note.diagnosis], ['Efficiency and cost-saving remarks', note.efficiency], ['Execution and sequencing notes', note.execution], ['Life extension, refurbishment and circularity', note.circularity]]} /></Ai></div> : null
          })}
          <h3>8.5 Interpretation</h3>
          {[['Scope 2', draft.scope2Insights], ['Scope 3 (estimate)', draft.scope3Insights], ['Material flow', draft.mfaInterpretation], ['Life cycle', draft.lcaInterpretation], ['Oven deviation analysis', draft.deviationAnalysis], ['Uncertainty', draft.uncertaintyNote]].filter(([, t]) => t).map(([k, t]) => <div key={k}><h4>{k}</h4><Prose text={t} /></div>)}
          <h3>8.6 General best-practices matrix</h3>
          {draft.generalTips?.length ? <Ai><Table head={['Equipment / process', 'Best practice']} rows={draft.generalTips.map((t) => [t.area, t.tip])} /></Ai> : <p className="muted">No general tips were generated.</p>}
          {draft.unverifiedFigures?.length > 0 && <p><Flag /> Figures quoted in AI text that were not found in the calculated facts: {draft.unverifiedFigures.join(', ')}.</p>}
        </>
      )}
    </Section>
  )

  const ch9 = (
    <Section n="9" id="ch9" title={CHAPTERS[8]}>
      {conclusion(audit, r).map((p, i) => <p key={i}>{p}</p>)}
    </Section>
  )

  const annexA = (
    <section className="sec chapter" id="annex-a"><h2>Annexure A: Enclosures</h2>
      <Enclosure title="list" head={['Enclosure', 'File / reference', 'Remark']} rows={audit.enclosures.map((x) => [x.name, x.reference, x.remark])} />
    </section>
  )

  // Annexure C is built before Annexure B so that the calculation sheets used by the forms are numbered too.
  const annexCIntro = (
    <section className="sec chapter" id="annex-c"><h2>Annexure C: Statutory Forms 1, 2 and 3</h2>
      <Analysis title="MEA, Form 1, Form 2 and Form 3" head={['Item', 'Value']} rows={[['Form 1: total energy (TOE)', rv(r.toe)], ['Form 1: SEC (TOE/MT)', rv(r.sec.toe)], ['Form 2: measures recommended', e.list.length], ['Form 2: annual savings (Rs Lakh)', rv(e.savings)], ['Form 3: previous measures reviewed', r.previous.length], ['Form 3: implemented fully', r.previous.filter((p) => p.status === 'Implemented').length]]} />
      <p className="muted">Form 1 is the annual energy consumption and SEC, Form 2 the measures recommended in this audit, and Form 3 the action taken on the previous audit. Each form follows on its own page.</p>
    </section>
  )
  const form1Sheet = calcRef([r.mkcal, r.toe, r.cost, r.sec.toe, r.sec.electrical, r.sec.thermal, r.sec.kcalKg], 'Form 1: total energy and SEC')
  const form3Sheet = calcRef(r.previous.flatMap((p) => [p.achieved, p.realisation]), 'Form 3: previous measures')
  const forms = (
    <>
      <section className="sec form">
        <h2>Form 1: Annual Energy Consumption and Specific Energy Consumption</h2>
        <Table head={['Field', 'Detail']} rows={[['Financial year', m.fy], ['Designated consumer / plant', m.client], ['Address', m.address || VERIFY], ['Products and annual production', m.products && audit.company.output ? `${m.products}: ${fmt(num(audit.company.output))} MT` : null]]} />
        <h3>Part A: Electricity consumption</h3>
        <Table head={['Source / feeder', 'Quantity (kWh)', 'Conversion (kcal/kWh)', 'Million kcal', 'TOE', 'Cost (Rs Lakh)']} rows={r.sources.filter((s) => s.electric).map((s) => [s.category === 'captive' ? `${s.name} (not added to total)` : s.name, r2(s.quantity, 0), s.gcv, rv(s.mkcal), rv(s.toe), rv(s.cost)])} />
        <h3>Part B: Fuel consumption</h3>
        <Table head={['Fuel', 'Unit', 'Average GCV (kcal/unit)', 'Quantity', 'Used for power generation', 'Used for process heat', 'Used as raw material', 'Million kcal', 'TOE', 'Cost (Rs Lakh)']} rows={form1(r.sources.filter((s) => !s.electric))} />
        <h3>Part C: Total energy and SEC</h3>
        {form1Sheet}
        <SignatureBlock approval={audit.approval} manager="Signature of Energy Manager" first />
      </section>

      <section className="sec form">
        <h2>Form 2: Energy Saving Measures Recommended in the Energy Audit Report</h2>
        <Table head={['Field', 'Detail']} rows={[['Financial year', m.fy], ['Designated consumer / plant', m.client], ['Audit report reference and date', m.reportRef && m.date ? `${m.reportRef} / ${m.date}` : null]]} />
        <Table wide head={['Sr. No.', 'Measure title and description', 'Target equipment / process', 'Horizon', 'Electrical savings (kWh)', 'Thermal savings', 'Energy savings (TOE/yr)', 'Cost savings (Rs Lakh/yr)', 'Investment (Rs Lakh)', 'Payback (months)', 'Risks']}
          rows={[...e.list.map((x, i) => [i + 1, `${x.title}: ${x.existing} → ${x.proposed}`, target(x), x.category, r2(x.elec, 0), x.thermal ? `${fmt(x.thermal)} ${x.uom}` : '0', rv(x.toe), rv(x.savings), x.investment, rv(x.payback), x.issues]), [NA, 'Total', NA, NA, r2(e.elec, 0), e.thermalText, rv(e.toe), rv(e.savings), rv(e.investment), rv(e.payback), NA]]} />
        <p className="muted">Total payback is investment-weighted: total investment / total annual saving × 12.</p>
        <SignatureBlock approval={audit.approval} manager="Countersigned by Energy Manager" />
      </section>

      <section className="sec form">
        <h2>Form 3: Action Taken on Measures Recommended in the Previous Energy Audit</h2>
        <Table head={['Field', 'Detail']} rows={[['Financial year', m.fy], ['Designated consumer / plant', m.client]]} />
        <Table wide head={['Sr. No.', 'Measure', 'Equipment', 'Recommended in FY', 'Estimated saving (Rs Lakh/yr)', 'Investment (Rs Lakh)', 'Action taken', 'Achieved elec. saving (kWh/yr)', 'Achieved thermal saving (SCM/yr)', 'Achieved saving (Rs Lakh/yr)', 'Realisation %', 'Remarks / reason']}
          rows={r.previous.map((p, i) => [i + 1, p.measure, p.equipment, p.year, p.estSaving, p.investment, p.status, p.actualElec, p.actualThermal, rv(p.achieved), rv(p.realisation), p.remarks])} />
        {form3Sheet}
        <div className="sign"><p>Signature of Energy Manager: ______________</p><p>Signature of Accredited Energy Auditor: ______________</p><p>Date: ______________</p></div>
      </section>
    </>
  )

  const annexD = (
    <section className="sec chapter" id="annex-d"><h2>Annexure D: Logger Readings</h2>
      <Enclosure title="logger data" head={['Time', 'Current (A)', 'kW', 'PF', 'V THD %', 'I THD %', 'Voltage (V)']} rows={readings.map((x) => [x.time, x.current, x.kw, x.pf, x.vthd, x.ithd, x.voltage])} />
    </section>
  )

  const annexE = (
    <section className="sec chapter" id="annex-e"><h2>Annexure E: Data Quality, Assumptions, Factors and Reconciliation</h2>
      <p>{audit.quality}</p>
      {m.xyz && <Ref title="values marked DUMMY or ASSUMPTION: not from the source audit report" head={['Section', 'Value', 'Marked', 'Remark']} rows={DUMMY_VALUES} />}
      <h3>E.1 Verified and default assumptions</h3>
      <Ref title="emission factors, calorific values and tariffs" head={['Source / activity', 'Calorific value', 'Emission factor', 'Reference', 'Tariff', 'Status']} rows={factorRows} />
      <Ref title="constants used" head={['Quantity', 'Value', 'Note']} rows={constants} />
      <h3>E.2 Instrument accuracy and logging uncertainty</h3>
      <Input title="instrument accuracy" head={['Instrument', 'Accuracy', 'Calibration validity']} rows={audit.instruments.map((s) => [s.name, s.accuracy, s.calibration])} />
      <p>Results carry the accuracy of the instruments above. Current and power logging covers {audit.pm.hours || VERIFY} hours and may not reflect seasonal or product-mix variation. The oven dry flue gas mass is approximated from the fuel analysis.</p>
      <h3>E.3 Cross-section reconciliation</h3>
      <Analysis title="Difference = reference − compared; % = difference / reference × 100" head={['Check', 'Reference', 'Reference value', 'Compared', 'Compared value', 'Difference', 'Difference %', 'Unit']} rows={r.reconciliation.map((x) => [x.item, x.referenceLabel, r2(x.reference), x.checkedLabel, r2(x.checked), r2(x.difference), r2(x.percent), x.unit])} />
      {r.missing.length > 0 && <><h3>E.4 Calculations awaiting data</h3><ul>{r.missing.map((x) => <li key={x}><Flag /> {x}</li>)}</ul></>}
    </section>
  )

  const annexF = (
    <section className="sec chapter" id="annex-f"><h2>Annexure F: Report in the Uploaded Format{audit.template.name ? ` (${audit.template.name})` : ''}</h2>
      {draft?.templateSections?.length > 0
        ? <Ai>{draft.templateSections.map((s, i) => <div key={i}><h3>{s.heading}</h3><p>{s.content}</p></div>)}</Ai>
        : <p>No report format was uploaded for this version, or AI drafting has not been run on it.</p>}
    </section>
  )

  // Last, so that it holds every calculation sheet registered above.
  const annexB = (
    <section className="sec chapter" id="annex-b"><h2>Annexure B: Calculation Sheets</h2>
      <p className="muted">Every worked calculation in this report is printed here once, numbered B-1 onward. The chapters point to these numbers.</p>
      {sheets.map((s) => <Calcs key={s.id} title={`${s.id}. ${s.title}`} items={s.items} />)}
    </section>
  )

  const body = (
    <article className="report">
      {m.xyz && <p className="print-mark">{XYZ_NOTICE}</p>}
      {m.sample && <p className="print-mark">{SAMPLE_NOTICE}</p>}
      {m.sample && <p className="sample-mark">{SAMPLE_NOTICE}</p>}
      {!issued && <p className="watermark">DRAFT. {r.missing.length ? `${r.missing.length} calculations are missing data. ` : ''}{audit.approval ? '' : 'Not yet signed off by the auditor.'}</p>}
      {cover}{declaration}{toc}{tablesList}{abbreviations}
      {exec}{ch1}{ch2}{ch3}{ch4}{ch5}{ch6}{ch7}{ch8}{ch9}
      {annexA}{annexB}{annexCIntro}{forms}{annexD}{annexE}{annexF}
    </article>
  )

  const firstPass = { n: 0, t: 0, list: [], known: [] }
  number(body, firstPass)
  const numbered = number(body, { n: 0, t: 0, list: [], known: firstPass.list })

  return (
    <>
      <div className="card stack controls">
        <div className="row">
          <button className="btn" disabled={busy === 'pdf'} onClick={exportPdf}>{busy === 'pdf' ? 'Building PDF…' : 'Export PDF'}</button>
          {!STATIC && <button className="ghost" onClick={() => print()}>Print</button>}
          {auditor && <button className="ghost" disabled={Boolean(busy) || !ai} onClick={() => run('ai', async () => { await action('ai'); setMessage('AI draft added to the report.') })}>{busy === 'ai' ? 'Drafting… this can take a few minutes' : 'Run AI drafting'}</button>}
          <label className="ghost filebtn">Upload report format<input type="file" accept=".docx,.xlsx,.pdf,.txt,.md" className="sr" onChange={(ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) run('template', () => readTemplate(f)) }} /></label>
          {audit.template.name && <button className="ghost" onClick={() => update((a) => { a.template = { name: '', text: '' } })}>Remove “{audit.template.name}”</button>}
        </div>
        <p className="muted">{STATIC ? 'Export PDF opens the print window. Choose “Save as PDF”, A4, Landscape, with “Background graphics” ticked.' : 'Export PDF downloads an A4 landscape file with page numbers.'}{auditor && !ai && (STATIC ? ' AI drafting is off in the online demo.' : ' AI drafting is off: add ANTHROPIC_API_KEY or GEMINI_API_KEY to .env and restart the server.')}{auditor && ai && ` AI drafting sends this audit’s data and uploaded format to ${ai}.`}</p>
        {auditor && !audit.approval && <form className="row" onSubmit={(ev) => { ev.preventDefault(); run('approve', () => action('approve', { name: signer, aea, designation })) }}><input className="signer" aria-label="Signing auditor name" placeholder="Signing auditor name" value={signer} onChange={(ev) => setSigner(ev.target.value)} /><input className="signer" aria-label="Accreditation number" placeholder="Accreditation number (e.g. AEA-0261)" value={aea} onChange={(ev) => setAea(ev.target.value)} /><input className="signer" aria-label="Designation" placeholder="Designation (optional)" value={designation} onChange={(ev) => setDesignation(ev.target.value)} /><button className="ghost" disabled={!signer.trim() || !aea.trim() || r.missing.length > 0}>Sign off report</button>{r.missing.length > 0 && <small>Resolve missing data first.</small>}</form>}
        <p className="status" role="status">{message}</p>
      </div>
      {auditor && draft?.enconSuggestions?.length > 0 && (
        <section className="card stack controls"><h2>AI ENCON suggestions</h2><p className="muted">The percentage is an AI estimate. Code computes the saving. Added measures stay in draft until you accept them under Manual input.</p>
          {draft.enconSuggestions.map((s, i) => <div key={i} className="suggest"><div><b>{s.title}</b><small>{s.machine} · {s.savingType} · {s.savingPercent} % · {s.basis}</small></div>
            <button className="ghost" disabled={audit.encon.some((x) => x.title === s.title)} onClick={() => addSuggestion(s)}>{audit.encon.some((x) => x.title === s.title) ? 'Added' : 'Add as draft'}</button></div>)}
        </section>
      )}
      {numbered}
    </>
  )
}

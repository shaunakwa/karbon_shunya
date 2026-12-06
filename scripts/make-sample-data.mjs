// Writes the ILLUSTRATIVE steel coil ledger to public/data/. Not actual company data. Deterministic: same output every run.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import writeXlsxFile from 'write-excel-file/node'
import { COLUMNS } from '../src/data/schema.js'

let seed = 42
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
const jitter = (spread) => 1 + (random() - 0.5) * spread
const round = (x, d = 1) => Number(x.toFixed(d))
const csv = (file, header, rows) =>
  writeFileSync(`public/data/${file}`, [header, ...rows.map((r) => header.map((h) => r[h] ?? ''))].map((r) => r.join(',')).join('\n') + '\n')

// monthly = typical energy per month; achieved = benchmark energy per unit / actual energy per unit
const machines = [
  ['PKL-01', 'Pickling Line', 'Pickling', 'electricity', 't', 325000, 18.4, 0.89, '#157a52'],
  ['CRM-02', 'Cold Rolling Mill', 'Rolling', 'electricity', 't', 185000, 13.5, 0.93, '#6b5b95'],
  ['FUR-03', 'CGL Annealing Furnace', 'Galvanizing', 'rlng', 't', 119700, 9.122, 0.83, '#b4472e'],
  ['CCL-04', 'CCL Curing Oven', 'Colour coating', 'rlng', 't', 100800, 11.794, 0.86, '#c0851a'],
  ['CMP-05', 'Air Compressor Station', 'Utility', 'electricity', 'm3', 237000, 0.096, 0.8, '#2f7f9e'],
  ['BLR-06', 'Process Steam Boiler', 'Utility', 'rlng', 't steam', 5242, 53.928, 0.89, '#7a5cb4'],
  ['CWP-07', 'Cooling Water Pumps', 'Utility', 'electricity', 'm3', 145000, 0.225, 0.9, '#0f9e6e'],
].map(([asset_id, name, type, activity_type, output_unit, monthly, benchmark, achieved, color]) =>
  ({ asset_id, name, type, activity_type, output_unit, benchmark_per_unit: round(benchmark, 3), color, monthly, achieved }))

const jobs = [['JOB-2291', 'Colour-coated coil'], ['JOB-2288', 'Cold-rolled coil'], ['JOB-2274', 'Galvanized coil'], ['JOB-2265', 'Pickled coil']]
  .map(([job_id, description]) => ({ job_id, description }))

// Planned tonnes per month of each product on each line: a product only loads the lines on its route.
const PLAN = { 'JOB-2265': 3000, 'JOB-2288': 1850, 'JOB-2274': 3550, 'JOB-2291': 7350 }
const RUNS = { 'PKL-01': ['JOB-2265', 'JOB-2288', 'JOB-2274', 'JOB-2291'], 'CRM-02': ['JOB-2288', 'JOB-2274', 'JOB-2291'], 'FUR-03': ['JOB-2274', 'JOB-2291'], 'CCL-04': ['JOB-2291'] }
const loaded = {}
function nextJob(asset, output) {
  const done = (loaded[asset] ??= {})
  const total = Object.values(done).reduce((a, b) => a + b, output)
  const planned = RUNS[asset].reduce((a, j) => a + PLAN[j], 0)
  const behind = (j) => (PLAN[j] / planned) * total - (done[j] ?? 0)
  const job = [...RUNS[asset]].sort((a, b) => behind(b) - behind(a))[0]
  done[job] = (done[job] ?? 0) + output
  return job
}

const note = 'Standard Default - Auditor to Verify with Site/Supplier Data'
const factors = [
  { activity_type: 'electricity', label: 'Purchased electricity', unit: 'kWh', scope: 2, kgco2e_per_unit: 0.675, version: 'CEA-v22.0', status: 'secondary', source: 'CEA CO2 Baseline Database v22.0 (FY 2025-26; verify against the official workbook)' },
  { activity_type: 'rlng', label: 'RLNG', unit: 'SCM', scope: 1, kgco2e_per_unit: 2.106, version: 'EPA-HHV', status: 'secondary', source: 'US EPA GHG Emission Factors Hub (HHV basis), per SCM at 10,000 kcal/SCM; verify' },
  { activity_type: 'diesel', label: 'Diesel', unit: 'L', scope: 1, kgco2e_per_unit: 2.66155, version: 'DESNZ-2026', status: 'secondary', source: 'UK DESNZ 100% mineral diesel (via third-party table; check workbook)' },
  { activity_type: 'lpg', label: 'LPG', unit: 'kg', scope: 1, kgco2e_per_unit: 2.93936, version: 'DESNZ-2026', status: 'secondary', source: 'UK DESNZ LPG (via third-party table; check workbook)' },
  { activity_type: 'steel', label: 'Hot-rolled coil', unit: 'kg', scope: 3, kgco2e_per_unit: 2.3, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'zinc', label: 'Zinc', unit: 'kg', scope: 3, kgco2e_per_unit: 3.86, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'paint', label: 'Paint and primer', unit: 'kg', scope: 3, kgco2e_per_unit: 2.8, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'hcl', label: 'Hydrochloric acid', unit: 'kg', scope: 3, kgco2e_per_unit: 1.2, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'water', label: 'Process water', unit: 'm3', scope: 3, kgco2e_per_unit: 0.344, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'freight_road', label: 'Inbound road freight', unit: 'tkm', scope: 3, kgco2e_per_unit: 0.1, version: 'default-1', status: 'placeholder', source: note },
  { activity_type: 'commute', label: 'Employee commute', unit: 'pkm', scope: 3, kgco2e_per_unit: 0.05, version: 'default-1', status: 'placeholder', source: note },
]
const unitOf = Object.fromEntries(factors.map((f) => [f.activity_type, f.unit]))
const plantMonthly = { diesel: 3500, lpg: 1500, steel: 16100000, zinc: 240000, paint: 150000, freight_road: 5900000, commute: 350000 }

const SHIFTS = { A: 1.08, B: 1.02, C: 0.9 }
const dates = []
for (let d = new Date('2025-04-01'); d <= new Date('2026-03-31'); d.setUTCDate(d.getUTCDate() + 1)) {
  if (d.getUTCDay() !== 0) dates.push(d.toISOString().slice(0, 10))
}

// Slots on the last day that wait in the approval queue.
const pendingSlots = [['FUR-03', 'B', 'R. Nandkumar'], ['PKL-01', 'A', 'S. Iyer'], ['CCL-04', 'A', 'M. Deshpande'], ['CRM-02', 'C', 'A. Khan']]
const last = dates.at(-1)

function reading(m, date, shift, progress, source) {
  const quantity = (m.monthly / 78) * SHIFTS[shift] * (1.08 - 0.1 * progress) * jitter(0.16)
  const night = m.asset_id === 'PKL-01' && shift === 'C' ? 0.85 : 1
  const output = (quantity * m.achieved * night * jitter(0.08)) / m.benchmark_per_unit
  const job = m.type === 'Utility' ? '' : nextJob(m.asset_id, output)
  return { date, shift, asset_id: m.asset_id, job_id: job, activity_type: m.activity_type, quantity: round(quantity),
    unit: unitOf[m.activity_type], output_qty: round(output), run_hours: round(5.5 + random() * 2.3), source,
    ref: `${source === 'iot' ? 'S' : 'M'}-${m.asset_id}-${date}-${shift}` }
}

const readings = []
const pending = []
dates.forEach((date, i) => {
  const progress = i / (dates.length - 1)
  for (const m of machines) {
    for (const shift of Object.keys(SHIFTS)) {
      const row = reading(m, date, shift, progress, m.activity_type === 'electricity' ? 'iot' : 'manual')
      const slot = date === last && pendingSlots.find(([a, s]) => a === m.asset_id && s === shift)
      if (slot) pending.push({ ...row, source: 'manual', ref: `P-${pending.length + 1}`, id: pending.length + 1, submitted_by: slot[2], submitted_at: `${date} 1${pending.length}:20` })
      else if (random() > 0.03) readings.push(row) // ~3% missing, like real sensors
    }
  }
  for (const [activity_type, monthly] of Object.entries(plantMonthly)) {
    readings.push({ date, asset_id: 'PLANT', activity_type, quantity: round((monthly / 26) * (1.05 - 0.07 * progress) * jitter(0.2)),
      unit: unitOf[activity_type], source: 'manual', ref: `M-${activity_type}-${date}` })
  }
})

const months = [...new Set(dates.map((d) => d.slice(0, 7)))]
csv('machines.csv', ['asset_id', 'name', 'type', 'activity_type', 'output_unit', 'benchmark_per_unit', 'color'], machines)
csv('jobs.csv', ['job_id', 'description'], jobs)
csv('factors.csv', ['activity_type', 'label', 'unit', 'scope', 'kgco2e_per_unit', 'version', 'status', 'source'], factors.map((f) => ({ ...f, source: `"${f.source}"` })))
csv('plant.csv', ['month', 'revenue_inr_lakh'], months.map((month) => ({ month, revenue_inr_lakh: round(98000 * jitter(0.1)) })))
csv('readings.csv', COLUMNS, readings)
csv('pending.csv', ['id', 'submitted_by', 'submitted_at', ...COLUMNS], pending)

// ---- LCA sample: coil products, BOM per tonne, derived work orders (monthly batches) ----
// CBAM: flat-rolled products of HS chapter 72 (7208, 7209, 7210) are listed in Regulation (EU) 2023/956 Annex I.
const products = [
  { product_id: 'P-PICKLED', job_id: 'JOB-2265', name: 'Pickled coil', cn_code: '7208 27', cbam_covered: 'yes', unit_mass_kg: 1000, unit_price_inr: 56000, scrap_rate: 0.02, route: 'PKL-01' },
  { product_id: 'P-CRC', job_id: 'JOB-2288', name: 'Cold-rolled coil', cn_code: '7209 17', cbam_covered: 'yes', unit_mass_kg: 1000, unit_price_inr: 64000, scrap_rate: 0.035, route: 'PKL-01|CRM-02' },
  { product_id: 'P-GI', job_id: 'JOB-2274', name: 'Galvanized coil', cn_code: '7210 49', cbam_covered: 'yes', unit_mass_kg: 1000, unit_price_inr: 74000, scrap_rate: 0.055, route: 'PKL-01|CRM-02|FUR-03' },
  { product_id: 'P-PPGI', job_id: 'JOB-2291', name: 'Colour-coated coil', cn_code: '7210 70', cbam_covered: 'yes', unit_mass_kg: 1000, unit_price_inr: 86000, scrap_rate: 0.08, route: 'PKL-01|CRM-02|FUR-03|CCL-04' },
]
// Bill of materials per tonne of good output. `stage` is where it enters: intake, a line, or spread along the route.
const bom = products.flatMap((p) => {
  const lines = p.route.split('|')
  return [
    ['Hot-rolled coil', 1000, 'steel', 'intake'],
    ['Inbound freight (t-km)', 420, 'freight_road', 'intake'],
    ['Hydrochloric acid', 17, 'hcl', 'PKL-01'],
    ['Zinc', 21, 'zinc', 'FUR-03'],
    ['Paint and primer', 14, 'paint', 'CCL-04'],
    ['Process water', round(0.45 * lines.length, 2), 'water', 'route'],
  ].filter(([, , , stage]) => stage === 'intake' || stage === 'route' || lines.includes(stage))
    .map(([material, mass_kg_per_unit, factor_id, stage]) => ({ product_id: p.product_id, material, mass_kg_per_unit, factor_id, stage, dqr: 'secondary' }))
})

// A work order = one product's output in one month, taken from the tagged readings of the last line on its route.
const woMap = new Map()
for (const r of readings) {
  const product = products.find((p) => p.job_id === r.job_id)
  if (!product || r.asset_id !== product.route.split('|').at(-1) || !(r.output_qty > 0)) continue
  const month = r.date.slice(0, 7)
  const key = `${product.product_id}|${month}`
  const wo = woMap.get(key) ?? { wo_id: `WO-${product.product_id.slice(2)}-${month}`, product_id: product.product_id, job_id: product.job_id, month, good_units: 0 }
  wo.good_units += r.output_qty
  woMap.set(key, wo)
}
const workorders = [...woMap.values()].sort((a, b) => a.wo_id.localeCompare(b.wo_id)).map((wo) => {
  const scrap = products.find((p) => p.product_id === wo.product_id).scrap_rate
  return { ...wo, good_units: round(wo.good_units), scrap_units: round(wo.good_units * scrap) }
})
csv('products.csv', ['product_id', 'job_id', 'name', 'cn_code', 'cbam_covered', 'unit_mass_kg', 'unit_price_inr', 'scrap_rate', 'route'], products)
csv('bom.csv', ['product_id', 'material', 'mass_kg_per_unit', 'factor_id', 'stage', 'dqr'], bom)
csv('workorders.csv', ['wo_id', 'product_id', 'job_id', 'month', 'good_units', 'scrap_units'], workorders)

// Upload examples: Sunday overtime, one shift per format so all three can be imported.
const example = (shift) => machines.slice(0, 4).map((m) => ({ ...reading(m, '2026-03-29', shift, 1, 'manual'), source: '' }))
const matrix = (rows) => [COLUMNS, ...rows.map((r) => COLUMNS.map((c) => r[c] ?? ''))]
csv('upload-examples/template.csv', COLUMNS, [])
csv('upload-examples/example.csv', COLUMNS, example('A'))
await writeXlsxFile(matrix(example('B')).map((r) => r.map((v) => (v === '' ? null : { value: v, type: typeof v === 'number' ? Number : String })))).toFile('public/data/upload-examples/example.xlsx')
const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent(`<style>body{font:9px sans-serif}td,th{text-align:left;padding:3px 7px;white-space:nowrap}</style><h3>Sample shift log (illustrative data)</h3><table>${matrix(example('C')).map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`)
await page.pdf({ path: 'public/data/upload-examples/example.pdf', landscape: true, format: 'A4' })
await browser.close()
console.log(readings.length, 'readings,', pending.length, 'pending')

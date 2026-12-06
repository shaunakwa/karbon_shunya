// XYZ Company: product footprint inputs for FY 2024-25, built from the report tables.
// Report values: good output per stage, energy per stage, CCL output, emission factors for RLNG, diesel and grid.
// DUMMY values (not in the report): stage input and scrap (yield %), sold HRPO, CRFH and GI/GL tonnes (derived), HR coil factor,
// freight factor and distance, and the monthly split (derived from the audit's monthly table).
import { SAMPLE_XYZ } from '../audit/sample_xyz.js'
import { lcaModel } from './engine.js'

export const XYZ_LCA_NOTE = 'XYZ sample: stage input, scrap, HR coil factor (2,300 kg CO2e/MT), freight (0.1 kg/t-km, 150 km) and the monthly split are DUMMY. Zinc and paint added at CGL and CCL are not modelled. Unit price is not given, so the economic cross-check is left out.'

const YIELD = { 'PKL-01': 0.98, 'CRM-02': 0.97, 'FUR-03': 0.98, 'CCL-04': 0.99 } // DUMMY yields; good output is from the report
const STAGES = ['PKL-01', 'CRM-02', 'FUR-03', 'CCL-04']
const ENERGY = { 'PKL-01': [3667141, 2342012.4], 'CRM-02': [34117302, 0], 'FUR-03': [27202456, 6249348], 'CCL-04': [4775016, 1778616] } // kWh, SCM (report, converted at 10,000 kcal/SCM)
const OVERHEAD = { kwh: 2017110, gas: 1490479.2, diesel: 18920 } // boiler, utilities balance, diesel (report)
const PRODUCTS = [
  { id: 'J-HRPO', name: 'HR pickled and oiled coil (HRPO)', cn: '7208', sold: 74668, last: 0, col: 'l1', mark: 'DUMMY (derived)' },
  { id: 'J-CRFH', name: 'Cold rolled full hard coil (CRFH)', cn: '7209', sold: 86318, last: 1, col: 'l1', mark: 'DUMMY (derived)' },
  { id: 'J-GIGL', name: 'Galvanised / galvalume coil (GI/GL)', cn: '7210', sold: 202238, last: 2, col: 'l2', mark: 'DUMMY (derived)' },
  { id: 'J-PPGI', name: 'Colour coated coil (PPGI/PPGL)', cn: '7210 70', sold: 113837, last: 3, col: 'l3', mark: 'Report (CCL output)' },
]
const MONTHS = ['2024-04', '2024-05', '2024-06', '2024-07', '2024-08', '2024-09', '2024-10', '2024-11', '2024-12', '2025-01', '2025-02', '2025-03']

const factors = [
  { activity_type: 'electricity', label: 'Purchased electricity', unit: 'kWh', scope: 2, kgco2e_per_unit: 0.71, version: 'CEA-v21.0', status: 'secondary', source: 'CEA CO2 Baseline Database v21.0, FY 2024-25' },
  { activity_type: 'rlng', label: 'RLNG', unit: 'SCM', scope: 1, kgco2e_per_unit: 2.349, version: 'source-report', status: 'primary', source: 'Source audit report (XYZ Company, FY 2024-25), Table 4: 0.2349 g/kcal x 10,000 kcal/SCM' },
  { activity_type: 'diesel', label: 'Diesel', unit: 'L', scope: 1, kgco2e_per_unit: 2.99, version: 'source-report', status: 'primary', source: 'Source audit report (XYZ Company, FY 2024-25), Table 4: 0.3251 g/kcal x 9,196 kcal/L' },
  { activity_type: 'steel', label: 'HR coil bought in (virgin)', unit: 'kg', scope: 3, kgco2e_per_unit: 2.3, version: 'DUMMY', status: 'placeholder', source: 'DUMMY: replace with supplier EPD' },
  { activity_type: 'freight_road', label: 'Inbound freight', unit: 't-km', scope: 3, kgco2e_per_unit: 0.1, version: 'DUMMY', status: 'placeholder', source: 'DUMMY' },
]

export function xyzData() {
  const monthly = SAMPLE_XYZ.monthly
  const share = (col) => { const t = monthly.reduce((a, m) => a + Number(m[col]), 0); return monthly.map((m) => Number(m[col]) / t) }
  // Mass entering each stage for each product, from its sold tonnes back through the yields. HR coil per tonne is the same chain.
  const inputAt = (p, i) => p.sold / STAGES.slice(i, p.last + 1).reduce((a, s) => a * YIELD[s], 1) // input to stage i for a product that ends at stage `last`
  const need = PRODUCTS.map((p) => ({ ...p, stageInput: STAGES.map((_, i) => (i <= p.last ? inputAt(p, i) : 0)) }))
  const stageTotal = STAGES.map((_, i) => need.reduce((a, p) => a + p.stageInput[i], 0))

  const products = need.map((p) => ({
    product_id: p.id, job_id: `XYZ-${p.id}`, name: p.name, cn_code: p.cn, cbam_covered: 'yes', unit_mass_kg: 1000, unit_price_inr: 'n/a',
    scrap_rate: p.stageInput[0] / p.sold - 1, route: STAGES.slice(0, p.last + 1).join('|'),
  }))
  const bom = need.flatMap((p) => [
    { product_id: p.id, material: 'HR coil', mass_kg_per_unit: 1000, factor_id: 'steel', stage: 'intake', dqr: 'secondary' },
    { product_id: p.id, material: 'Inbound freight (t-km)', mass_kg_per_unit: 150, factor_id: 'freight_road', stage: 'intake', dqr: 'secondary' },
  ])
  const workorders = []
  const rows = []
  const reading = (date, asset_id, activity_type, quantity, unit, job_id, ref) => rows.push({ date, shift: 'A', asset_id, activity_type, quantity, unit, job_id, source: 'derived', ref, run_hours: 0 })
  need.forEach((p, k) => {
    const split = share(p.col)
    MONTHS.forEach((month, m) => {
      const good = p.sold * split[m]
      workorders.push({ wo_id: `WO-${p.id}-${month}`, product_id: p.id, job_id: `XYZ-${p.id}`, month, good_units: good, scrap_units: good * products[k].scrap_rate })
      STAGES.forEach((asset, i) => {
        if (i > p.last) return
        const ref = `DUMMY monthly split of report totals (${p.id} ${asset})`
        const [kwh, gas] = ENERGY[asset]
        const w = (p.stageInput[i] / stageTotal[i]) * split[m] // this product-month's share of the stage's annual energy
        if (kwh) reading(`${month}-15`, asset, 'electricity', kwh * w, 'kWh', `XYZ-${p.id}`, ref)
        if (gas) reading(`${month}-15`, asset, 'rlng', gas * w, 'SCM', `XYZ-${p.id}`, ref)
      })
    })
  })
  // Facility overhead: boiler gas, utilities balance power and diesel, spread over the months by the audit's monthly power.
  const power = share('kwh')
  MONTHS.forEach((month, m) => {
    reading(`${month}-15`, 'CWP-07', 'electricity', OVERHEAD.kwh * power[m], 'kWh', '', 'Utilities and others (balance), DUMMY monthly split')
    reading(`${month}-15`, 'BLR-06', 'rlng', OVERHEAD.gas * power[m], 'SCM', '', 'Boiler gas, DUMMY monthly split')
    reading(`${month}-15`, 'PLANT', 'diesel', OVERHEAD.diesel * power[m], 'L', '', 'Diesel, DUMMY monthly split')
  })
  return { lca: lcaModel({ model: { factors }, products, bom, workorders }), rows }
}

// Illustrative steel coil plant. Not actual data of any company.
import { toMetricGas } from './units.js'
export const CLIENT = 'XYZ Company'
export const SAMPLE_NOTICE = 'Illustrative sample data — not actual XYZ Company data'
export const LIFE_STAGES = ['', 'Raw Material', 'Manufacturing', 'Active Use & Operation', 'Mid-Life Overhaul', 'End-of-Life']
export const NINE_R = ['', 'R0 Refuse', 'R1 Rethink', 'R2 Reduce', 'R3 Reuse', 'R4 Repair', 'R5 Refurbish', 'R6 Remanufacture', 'R7 Repurpose', 'R8 Recycle', 'R9 Recover']
export const SCOPE3_CATEGORIES = ['1 Purchased goods and services', '2 Capital goods', '3 Fuel and energy related activities', '4 Upstream transportation', '5 Waste generated in operations', '6 Business travel', '7 Employee commuting', '8 Upstream leased assets', '9 Downstream transportation', '10 Processing of sold products', '11 Use of sold products', '12 End-of-life treatment of sold products', '13 Downstream leased assets', '14 Franchises', '15 Investments']
export const FACTOR_STATUS = ['Standard default', 'Verified']
const FRAMEWORK = {
  objectives: ['Evaluate the performance of major energy-consuming processes and equipment.', 'Identify gaps against design or expected efficiency benchmarks.', 'Estimate fuel and energy resource consumption and efficiency.', 'Reduce specific energy consumption through audit, technical assistance, process optimisation and technology upgradation.', 'Recommend feasible, cost-effective energy conservation measures.'].join('\n'),
  deliverables: ['Field visit for data collection', 'Data analysis and report preparation', 'Deviation from design, causes and operational measures', 'Energy conservation opportunities and performance improvement', 'MEA report, Form 1, Form 2 and Form 3 preparation', 'Personnel energy-efficiency training programme'].join('\n'),
}
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']
const SEASON = [0.96, 0.99, 0.94, 0.92, 0.95, 0.98, 1.02, 1.01, 1.05, 1.06, 1.0, 1.08]
const DIESEL = [3300, 3400, 3600, 3900, 3800, 3500, 3300, 3200, 3400, 3500, 3500, 3600]
const LPG = [1450, 1500, 1400, 1380, 1420, 1500, 1560, 1550, 1580, 1600, 1520, 1540]
const monthly = MONTHS.map((month, i) => ({
  month, kwh: Math.round(1450000 * SEASON[i]), gas: Math.round((9200 * SEASON[i] + (i % 3) * 110) * 25.2),
  l1: Math.round(15800 * SEASON[i]), l2: Math.round(11900 * SEASON[i]), l3: Math.round(7400 * SEASON[i]),
  diesel: DIESEL[i], lpg: LPG[i], fo: '', coal: '',
}))

const CURRENT = [168, 172, 175, 181, 178, 236, 183, 176, 170, 104, 169, 174, 188, 192, 179]
const readings = CURRENT.map((current, i) => {
  const minutes = 9 * 60 + i * 30
  const pf = [0.86, 0.85, 0.87][i % 3]
  return {
    time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
    current, voltage: 412 + (i % 4) * 2, pf, kw: Math.round(Math.sqrt(3) * 415 * current * pf / 100) / 10,
    vthd: 2.8 + (i % 3) * 0.3, ithd: current > 220 ? 14.6 : 8.2 + (i % 4) * 0.4,
  }
})

export const SAMPLE = {
  meta: {
    title: 'Detailed Energy and Carbon Audit Report', client: CLIENT, location: '',
    address: '', fy: '2025-26', version: '0.1', date: '2026-12-05', reportRef: 'KS/EA/2025-26/01',
    products: 'Coated and colour-coated steel coil', lines: ['Pickling', 'CGL', 'CCL'], sample: true,
  },
  company: { established: '', rated: '120000', output: '88000', otherPlants: '', otherSectors: '', baseline: '19500', baselineSec: '0.0515' },
  framework: FRAMEWORK,
  schedule: [
    { date: '2026-11-16', time: '10:00', activity: 'Opening meeting' }, { date: '2026-11-16', time: '11:30', activity: 'Plant walk-through' },
    { date: '2026-11-17', time: '09:00', activity: 'Instrument logging' }, { date: '2026-11-20', time: '10:00', activity: 'Data analysis' },
    { date: '2026-11-24', time: '15:00', activity: 'Closing meeting' },
  ],
  instruments: [
    { name: 'Power analyser', parameter: 'kW, kVA, PF, A, V, THD', make: 'Sample PA-3', range: '0-1000 V, 0-3000 A', accuracy: '±1%', calibration: 'Valid to 2027-03' },
    { name: 'Flue gas analyser', parameter: 'O2, CO, CO2, temperature', make: 'Sample FG-2', range: '0-21% O2', accuracy: '±0.2% O2', calibration: 'Valid to 2027-01' },
  ],
  processes: [
    { name: 'Pickling', auxiliary: 'No', description: 'Acid removal of mill scale from hot-rolled coil; part of the pickled coil is dispatched or stocked', input: 'Hot-rolled coil', inputQty: '193000', output: 'Pickled coil', outputQty: '189000', waste: '3800', utility: 'Electricity, RLNG' },
    { name: 'Cold rolling mill (CRM)', auxiliary: 'No', description: 'Thickness reduction of pickled coil', input: 'Pickled coil', inputQty: '148000', output: 'Cold-rolled coil', outputQty: '145000', waste: '2800', utility: 'Electricity' },
    { name: 'CGL', auxiliary: 'No', description: 'Continuous galvanizing line with annealing furnace; part of the galvanized coil is dispatched or stocked', input: 'Cold-rolled coil', inputQty: '145000', output: 'Galvanized coil', outputQty: '142000', waste: '2800', utility: 'Electricity, RLNG' },
    { name: 'CCL', auxiliary: 'No', description: 'Colour coating line with paint curing ovens', input: 'Galvanized coil', inputQty: '90500', output: 'Colour-coated coil', outputQty: '88000', waste: '2300', utility: 'Electricity, RLNG' },
    { name: 'Compressed air station', auxiliary: 'Yes', description: 'Screw compressors supplying all lines', input: '', inputQty: '', output: 'Compressed air', outputQty: '', waste: '', utility: 'Electricity' },
    { name: 'Cooling water, boiler and utilities', auxiliary: 'Yes', description: 'Cooling water pumps, cooling towers and process steam boiler', input: '', inputQty: '', output: 'Cooling water, steam', outputQty: '', waste: '', utility: 'Electricity, RLNG' },
    { name: 'Effluent treatment and acid regeneration', auxiliary: 'Yes', description: 'Non-flow plant treating pickling effluent', input: '', inputQty: '', output: 'Treated water', outputQty: '', waste: '', utility: 'Electricity' },
  ],
  monthly,
  sources: [
    { name: 'Grid electricity', category: 'grid', unit: 'kWh', qty: '', gcv: '860', ef: '', efSource: '', rate: '8.2', qtyPower: '', qtyProcess: '', qtyRaw: '', monthKey: 'kwh', status: 'Standard default' },
    { name: 'RLNG', category: 'gas', unit: 'SCM', qty: '', gcv: '10000', ef: '2.106', efSource: 'US EPA GHG Emission Factors Hub (HHV basis), per SCM at 10,000 kcal/SCM; verify', rate: '45.63', qtyPower: '0', qtyProcess: '', qtyRaw: '0', monthKey: 'gas', status: 'Standard default' },
    { name: 'Diesel (DG sets)', category: 'liquid', unit: 'L', qty: '', gcv: '9100', ef: '2.66155', efSource: 'UK DESNZ mineral diesel (secondary); verify', rate: '92', qtyPower: '42000', qtyProcess: '', qtyRaw: '0', monthKey: 'diesel', status: 'Standard default' },
    { name: 'LPG (cutting and canteen)', category: 'gas', unit: 'kg', qty: '', gcv: '11900', ef: '2.93936', efSource: 'UK DESNZ LPG (secondary); verify', rate: '95', qtyPower: '0', qtyProcess: '', qtyRaw: '0', monthKey: 'lpg', status: 'Standard default' },
  ],
  machines: [
    { name: 'CCL curing oven', line: 'CCL', kwh: '2100000', gas: '1209600', mfaIn: '90500', mfaOut: '88000', mfaWaste: '2300', lifeStage: 'Mid-Life Overhaul', nineR: 'R5 Refurbish' },
    { name: 'CGL annealing furnace', line: 'CGL', kwh: '3600000', gas: '1436400', mfaIn: '145000', mfaOut: '142000', mfaWaste: '2800', lifeStage: 'Active Use & Operation', nineR: 'R2 Reduce' },
    { name: 'Pickling line drives', line: 'Pickling', kwh: '3900000', gas: '88200', mfaIn: '193000', mfaOut: '189000', mfaWaste: '3800', lifeStage: 'Active Use & Operation', nineR: '' },
    { name: 'CRM mill drives', line: 'CRM', kwh: '2200000', gas: '0', mfaIn: '148000', mfaOut: '145000', mfaWaste: '2800', lifeStage: 'Active Use & Operation', nineR: '' },
    { name: 'Air compressors', line: 'Utility', kwh: '2850000', gas: '0', mfaIn: '', mfaOut: '', mfaWaste: '', lifeStage: 'Active Use & Operation', nineR: 'R4 Repair' },
    { name: 'Cooling water pumps', line: 'Utility', kwh: '1750000', gas: '0', mfaIn: '', mfaOut: '', mfaWaste: '', lifeStage: 'Active Use & Operation', nineR: '' },
    { name: 'Process steam boiler', line: 'Utility', kwh: '250000', gas: '63000', mfaIn: '', mfaOut: '', mfaWaste: '', lifeStage: 'Active Use & Operation', nineR: '' },
  ],
  motors: [
    { name: 'M01 Pickling pump', rated: '75', active: '46', efficiency: '94' }, { name: 'M02 CGL blower', rated: '110', active: '86', efficiency: '95' },
    { name: 'M03 Compressor 1', rated: '160', active: '142', efficiency: '95' }, { name: 'M04 Cooling pump', rated: '55', active: '33', efficiency: '' },
  ],
  scope3: [
    { category: '1 Purchased goods and services', activity: 'Hot-rolled coil (integrated steel route)', quantity: '193000', unit: 't', ef: '2300', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '1 Purchased goods and services', activity: 'Zinc for galvanizing', quantity: '2900', unit: 't', ef: '3860', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '1 Purchased goods and services', activity: 'Paints, primers and solvents', quantity: '1800', unit: 't', ef: '2800', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '1 Purchased goods and services', activity: 'Hydrochloric acid for pickling', quantity: '3500', unit: 't', ef: '1200', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '1 Purchased goods and services', activity: 'Process water supply', quantity: '420000', unit: 'm3', ef: '0.344', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '2 Capital goods', activity: 'Plant machinery and spares purchased', quantity: '4200', unit: 'Rs Lakh', ef: '45', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '3 Fuel and energy related activities', activity: 'Grid transmission and distribution losses', quantity: '17342000', unit: 'kWh', ef: '0.1', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '4 Upstream transportation', activity: 'Inbound coil by rail', quantity: '96000000', unit: 't-km', ef: '0.025', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '4 Upstream transportation', activity: 'Inbound material by road', quantity: '14000000', unit: 't-km', ef: '0.1', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '5 Waste generated in operations', activity: 'Process scrap sent for recycling', quantity: '11700', unit: 't', ef: '21', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '5 Waste generated in operations', activity: 'Pickling and effluent sludge disposal', quantity: '900', unit: 't', ef: '460', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '6 Business travel', activity: 'Air and rail travel', quantity: '620000', unit: 'passenger-km', ef: '0.15', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '7 Employee commuting', activity: 'Bus and two-wheeler commuting', quantity: '4200000', unit: 'passenger-km', ef: '0.05', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '9 Downstream transportation', activity: 'Finished coil dispatch by road', quantity: '70400000', unit: 't-km', ef: '0.1', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
    { category: '12 End-of-life treatment of sold products', activity: 'Recycling of sold coated steel', quantity: '88000', unit: 't', ef: '25', source: 'Standard Default — Auditor to Verify with Site/Supplier Data', status: 'Standard default' },
  ],
  secondLife: [
    { name: 'Old cooling water pump (illustrative)', rated: '55', age: '14', condition: 'Fair', status: 'Being replaced', oldEff: '78', newEff: '88', duty: 'Standby for the pickling rinse line', hours: '1200', load: '70', embodied: '2400', embodiedSource: 'Illustrative: verify with the maker EPD', resale: '', scrapValue: '', refrigerant: 'No' },
    { name: 'Old air conditioning unit (illustrative)', rated: '22', age: '16', condition: 'Poor', status: 'Spare', oldEff: '60', newEff: '85', duty: 'None', hours: '2000', load: '60', embodied: '3100', embodiedSource: 'Illustrative: verify with the maker EPD', resale: '', scrapValue: '', refrigerant: 'Yes' },
  ],
  returns: [
    { material: 'Hot-rolled coil', total: '1000', returned: '50', from: 'Customer cut-offs (illustrative)', use: 'Reused directly at this plant', virginEf: '2.3', virginSource: 'Illustrative: same as the standard default', returnedEf: '0.6', returnedSource: 'Illustrative: verify with supplier data', tkm: '', transportEf: '', evidence: 'RET-2025-001' },
    { material: 'Zinc', total: '100', returned: '12', from: 'Galvanizing dross', use: 'Sent to another plant for remelting', virginEf: '3.86', virginSource: 'Illustrative: verify', returnedEf: '1.2', returnedSource: 'Illustrative: verify', tkm: '', transportEf: '', evidence: 'RET-2025-002' },
  ],
  previous: [
    { measure: 'Variable frequency drive on cooling water pump', equipment: 'Cooling water pumps', year: '2022-23', estSaving: '14', investment: '9', status: 'Implemented', actualElec: '152000', actualThermal: '', remarks: 'Verified from sub-meter' },
    { measure: 'Annealing furnace insulation repair', equipment: 'CGL annealing furnace', year: '2022-23', estSaving: '32', investment: '18', status: 'Partially implemented', actualElec: '', actualThermal: '47880', remarks: 'Balance work in next shutdown' },
    { measure: 'LED lighting in coil storage bays', equipment: 'Lighting', year: '2022-23', estSaving: '6', investment: '7', status: 'Not implemented', actualElec: '', actualThermal: '', remarks: 'Budget not released' },
  ],
  oven: { name: 'CCL curing oven', c: '73.5', h: '23.5', o: '0', s: '0', moisture: '0', gcv: '13000', o2: '7.5', co: '0.01', co2: '7.6', flueT: '330', ambT: '32', humidity: '0.018', surface: '4', openings: '5', other: '12', benchmark: '65' },
  power: { kw: '1800', pfOld: '0.88', pfNew: '0.99', voltage: '415', current: '180', demand: '3200', solar: '0' },
  pm: { machine: 'M03 Compressor 1', hours: '7', ul: '220', ll: '120', readings },
  encon: [
    { title: 'Fix compressed air leaks and lower header pressure', category: 'Short', equipment: 'Air compressors', existing: 'Leakage and excess header pressure', proposed: 'Leak survey, repair and pressure set-point reduction', elecKwh: '285000', thermalQty: '', thermalUom: '', elecRate: '', thermalRate: '', investment: '4.5', issues: 'Weekend shutdown needed', status: 'accepted', origin: 'Sample' },
    { title: 'Recuperator on curing oven exhaust', category: 'Mid', equipment: 'CCL curing oven', existing: 'Hot exhaust vented', proposed: 'Preheat combustion air with exhaust heat', elecKwh: '', thermalQty: '95760', thermalUom: 'SCM', elecRate: '', thermalRate: '', investment: '38', issues: 'Duct space and line stoppage', status: 'accepted', origin: 'Sample' },
  ],
  lca: { goal: 'Estimate the energy-related footprint of finished coil', scope: 'On-site fuel combustion and purchased electricity', boundary: 'Gate-to-gate (energy); upstream steel and downstream stages excluded', unit: '1 MT of finished colour-coated coil' },
  quality: 'Illustrative sample data. Tariffs, calorific values, emission factors, capacity and activity data are standard defaults to be replaced with plant bills, site records and verified sources.',
  enclosures: [{ name: 'Utility bills (12 months)', reference: '', remark: 'To be attached' }, { name: 'Sub-meter / logger files', reference: '', remark: 'To be attached' }, { name: 'Calibration certificates', reference: '', remark: 'To be attached' }],
  template: { name: '', text: '' },
  ai: null,
  approval: null,
}

const blankRow = (row) => Object.fromEntries(Object.keys(row).map((k) => [k, '']))
export const BLANK = {
  ...SAMPLE,
  meta: { ...SAMPLE.meta, client: '', location: '', address: '', reportRef: '', products: '', sample: false },
  company: blankRow(SAMPLE.company), framework: FRAMEWORK, schedule: [], instruments: [], processes: [],
  monthly: MONTHS.map((month) => ({ month, kwh: '', gas: '', l1: '', l2: '', l3: '', diesel: '', lpg: '', fo: '', coal: '' })),
  sources: SAMPLE.sources.map((s) => ({ ...s, qty: '', rate: '', qtyPower: '', qtyProcess: '', qtyRaw: '' })),
  machines: [], motors: [], scope3: [], secondLife: [], returns: [], previous: [], oven: blankRow(SAMPLE.oven), power: blankRow(SAMPLE.power),
  pm: { machine: '', hours: '', ul: '', ll: '', readings: [] }, encon: [], lca: blankRow(SAMPLE.lca), quality: '', enclosures: SAMPLE.enclosures,
}

const OLD_SAMPLE = 'Sample Coil Processing Ltd (synthetic)'
const fill = (defaults, row) => ({ ...defaults, ...row })

// Brings a stored audit up to the current shape. The earlier built-in sample is replaced by the current one.
export function upgrade(stored) {
  const audit = toMetricGas(stored) // gas used to be stored in MMBTU
  if (audit.meta?.client === OLD_SAMPLE) return SAMPLE
  if (audit.scope3 && audit.previous && audit.framework) return audit.secondLife && audit.returns ? audit : { ...audit, secondLife: audit.secondLife ?? [], returns: audit.returns ?? [] }
  return {
    ...audit,
    meta: fill({ sample: false }, audit.meta),
    company: fill({ baselineSec: '' }, audit.company),
    framework: audit.framework ?? FRAMEWORK,
    monthly: audit.monthly.map((m) => fill({ diesel: '', lpg: '', fo: '', coal: '' }, m)),
    sources: audit.sources.map((s) => fill({ monthKey: '', status: FACTOR_STATUS[0] }, s)),
    machines: audit.machines.map((m) => fill({ mfaIn: '', mfaOut: '', mfaWaste: '', lifeStage: '', nineR: '' }, m)),
    scope3: audit.scope3 ?? [],
    previous: audit.previous ?? [],
    secondLife: audit.secondLife ?? [],
    returns: audit.returns ?? [],
  }
}

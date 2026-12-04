// Synthetic steel coil plant. Not data from any real company.
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']
const SEASON = [0.96, 0.99, 0.94, 0.92, 0.95, 0.98, 1.02, 1.01, 1.05, 1.06, 1.0, 1.08]
const monthly = MONTHS.map((month, i) => ({
  month, kwh: Math.round(1450000 * SEASON[i]), gas: Math.round(9200 * SEASON[i] + (i % 3) * 110),
  l1: Math.round(15800 * SEASON[i]), l2: Math.round(11900 * SEASON[i]), l3: Math.round(7400 * SEASON[i]),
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
    title: 'Detailed Energy and Carbon Audit Report', client: 'Sample Coil Processing Ltd (synthetic)', location: 'Pune, Maharashtra',
    address: 'Plot 00, Industrial Area, Pune (synthetic)', fy: '2025-26', version: '0.1', date: '2026-12-04', reportRef: 'KS/EA/SAMPLE/01',
    products: 'Coated and colour-coated steel coil', lines: ['Pickling', 'CGL', 'CCL'],
  },
  company: { established: '2008', rated: '120000', output: '88000', otherPlants: 'Tube mill (synthetic)', otherSectors: 'Warehousing', baseline: '19500' },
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
    { name: 'Pickling', auxiliary: 'No', description: 'Acid removal of mill scale from hot-rolled coil', input: 'Hot-rolled coil', inputQty: '193000', output: 'Pickled coil', outputQty: '189000', waste: '4000', energy: 'Electricity, NG' },
    { name: 'CGL', auxiliary: 'No', description: 'Continuous galvanizing line with annealing furnace', input: 'Pickled / cold-rolled coil', inputQty: '145000', output: 'Galvanized coil', outputQty: '142000', waste: '3000', energy: 'Electricity, NG' },
    { name: 'CCL', auxiliary: 'No', description: 'Colour coating line with paint curing ovens', input: 'Galvanized coil', inputQty: '90500', output: 'Colour-coated coil', outputQty: '88000', waste: '2500', energy: 'Electricity, NG' },
    { name: 'Compressed air station', auxiliary: 'Yes', description: 'Screw compressors supplying all lines', input: '', inputQty: '', output: 'Compressed air', outputQty: '', waste: '', energy: 'Electricity' },
  ],
  monthly,
  sources: [
    { name: 'Grid electricity', category: 'grid', unit: 'kWh', qty: '', gcv: '860', ef: '', efSource: '', rate: '8.2', qtyPower: '', qtyProcess: '', qtyRaw: '' },
    { name: 'RLNG', category: 'gas', unit: 'MMBTU', qty: '', gcv: '252000', ef: '53.06', efSource: 'US EPA GHG Emission Factors Hub (HHV basis); verify', rate: '1150', qtyPower: '0', qtyProcess: '', qtyRaw: '0' },
    { name: 'Diesel (DG sets)', category: 'liquid', unit: 'L', qty: '42000', gcv: '9100', ef: '2.66155', efSource: 'UK DESNZ mineral diesel (secondary); verify', rate: '92', qtyPower: '42000', qtyProcess: '0', qtyRaw: '0' },
  ],
  machines: [
    { name: 'CCL curing oven', line: 'CCL', kwh: '2100000', gas: '48000' }, { name: 'CGL annealing furnace', line: 'CGL', kwh: '3600000', gas: '57000' },
    { name: 'Pickling line drives', line: 'Pickling', kwh: '3900000', gas: '3500' }, { name: 'Air compressors', line: 'Utility', kwh: '2850000', gas: '0' },
    { name: 'Cooling water pumps', line: 'Utility', kwh: '1750000', gas: '0' },
  ],
  motors: [
    { name: 'M01 Pickling pump', rated: '75', active: '46', efficiency: '94' }, { name: 'M02 CGL blower', rated: '110', active: '86', efficiency: '95' },
    { name: 'M03 Compressor 1', rated: '160', active: '142', efficiency: '95' }, { name: 'M04 Cooling pump', rated: '55', active: '33', efficiency: '' },
  ],
  oven: { name: 'CCL curing oven', c: '73.5', h: '23.5', o: '0', s: '0', moisture: '0', gcv: '13000', o2: '7.5', co: '0.01', co2: '7.6', flueT: '330', ambT: '32', humidity: '0.018', surface: '4', openings: '5', other: '12', benchmark: '65' },
  power: { kw: '1800', pfOld: '0.88', pfNew: '0.99', voltage: '415', current: '180', demand: '3200', solar: '0' },
  pm: { machine: 'M03 Compressor 1', hours: '7', ul: '220', ll: '120', readings },
  encon: [
    { title: 'Fix compressed air leaks and lower header pressure', category: 'Short', equipment: 'Air compressors', existing: 'Leakage and excess header pressure', proposed: 'Leak survey, repair and pressure set-point reduction', elecKwh: '285000', thermalQty: '', thermalUom: '', elecRate: '', thermalRate: '', investment: '4.5', issues: 'Weekend shutdown needed', status: 'accepted', origin: 'Sample' },
    { title: 'Recuperator on curing oven exhaust', category: 'Mid', equipment: 'CCL curing oven', existing: 'Hot exhaust vented', proposed: 'Preheat combustion air with exhaust heat', elecKwh: '', thermalQty: '3800', thermalUom: 'MMBTU', elecRate: '', thermalRate: '', investment: '38', issues: 'Duct space and line stoppage', status: 'accepted', origin: 'Sample' },
  ],
  lca: { goal: 'Estimate the energy-related footprint of finished coil', scope: 'On-site fuel combustion and purchased electricity', boundary: 'Gate-to-gate (energy); upstream steel and downstream stages excluded', unit: '1 MT of finished colour-coated coil' },
  quality: 'Synthetic sample data. Tariffs, GCV and emission factors are assumptions to be replaced with plant bills and verified sources.',
  enclosures: [{ name: 'Utility bills (12 months)', reference: '', remark: 'To be attached' }, { name: 'Sub-meter / logger files', reference: '', remark: 'To be attached' }, { name: 'Calibration certificates', reference: '', remark: 'To be attached' }],
  template: { name: '', text: '' },
  ai: null,
  approval: null,
}

const blankRow = (row) => Object.fromEntries(Object.keys(row).map((k) => [k, '']))
export const BLANK = {
  ...SAMPLE,
  meta: { ...SAMPLE.meta, client: '', location: '', address: '', reportRef: '', products: '' },
  company: blankRow(SAMPLE.company), schedule: [], instruments: [], processes: [],
  monthly: MONTHS.map((month) => ({ month, kwh: '', gas: '', l1: '', l2: '', l3: '' })),
  sources: SAMPLE.sources.map((s) => ({ ...s, qty: '', rate: '', qtyPower: '', qtyProcess: '', qtyRaw: '' })),
  machines: [], motors: [], oven: blankRow(SAMPLE.oven), power: blankRow(SAMPLE.power),
  pm: { machine: '', hours: '', ul: '', ll: '', readings: [] }, encon: [], lca: blankRow(SAMPLE.lca), quality: '',
}

// Deterministic audit calculations. Pure functions. A missing input gives value null: the cell stays blank and is flagged.
export const VERIFY = '[VERIFY / INPUT REQUIRED]'
export const DEFAULT_NOTE = 'Standard Default — Auditor to Verify with Site/Supplier Data'
export const GRID_EF = { '2025-26': [0.675, 'CEA CO2 Baseline Database v22.0'], '2024-25': [0.71, 'CEA CO2 Baseline Database v21.0'] }

export const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null
  const n = Number(String(v).replaceAll(',', ''))
  return Number.isFinite(n) ? n : null
}
export const fmt = (v, dp = 2) => (v === null || v === undefined ? '' : v.toLocaleString('en-IN', { maximumFractionDigits: dp }))

// `expr` names its inputs in braces; `inputs` maps each name to [value, unit].
// `notes` says where an input came from, e.g. { P: 'saleable output, step 1' }, and is shown beside the value.
export function calc(label, expr, inputs, fn, unit, dp = 2, notes = {}) {
  const values = Object.fromEntries(Object.entries(inputs).map(([k, [v]]) => [k, num(v)]))
  const raw = Object.values(values).some((v) => v === null) ? null : fn(values)
  const value = Number.isFinite(raw) ? raw : null
  return {
    label, unit, dp, value,
    formula: expr.replace(/[{}]/g, ''),
    substitution: expr.replace(/\{(.*?)\}/g, (_, k) => `${values[k] === null ? VERIFY : fmt(values[k], 4)}${inputs[k][1] ? ` ${inputs[k][1]}` : ''}${notes[k] ? ` (${notes[k]})` : ''}`),
  }
}

const sum = (list) => (list.length && list.every((v) => v !== null) ? list.reduce((a, b) => a + b, 0) : null)
const total = (label, items, unit, dp = 2) => {
  const value = sum(items.map((i) => i.value))
  return { label, unit, dp, value, formula: `Sum of ${items.length} items`, substitution: items.map((i) => (i.value === null ? VERIFY : fmt(i.value, dp))).join(' + ') || VERIFY }
}

export const stats = (values) => {
  const known = values.map(num).filter((v) => v !== null)
  if (!known.length) return { total: null, average: null, min: null, max: null, count: 0 }
  const t = known.reduce((a, b) => a + b, 0)
  return { total: t, average: t / known.length, min: Math.min(...known), max: Math.max(...known), count: known.length }
}

// One plain line per step, e.g. "Electrical loading = 5.96 / 7.5 × 100 = 79.5 %", for the motor table and the report.
export function motorWorked(m) {
  const f = (c, dp = 1) => (c && c.value !== null ? fmt(c.value, dp) : VERIFY)
  const lines = [`Electrical loading = ${m.active} / ${m.rated} × 100 = ${f(m.loading)} %`]
  if (m.bee) {
    lines.push(`Full-load input = ${m.rated} / ${fmt(num(m.efficiency) / 100, 2)} = ${f(m.fullLoad, 2)} kW`)
    lines.push(`Motor load (BEE) = ${m.active} / ${f(m.fullLoad, 2)} × 100 = ${f(m.bee)} % → ${m.band}`)
  } else lines.push(`Efficiency not given, so simple loading is used → ${m.remark}`)
  return lines
}
export const loadingRemark = (pct) => (pct === null ? '' : pct < 70 ? 'Under Loading' : pct <= 85 ? 'Sufficient Loading' : 'Optimal or High Loading')

// The gas source whose quantity comes from the monthly table. Its GCV converts SCM into energy.
export const gasSource = (a) => a.sources.find((s) => s.category === 'gas' && s.unit === 'SCM' && (s.monthKey === 'gas' || !s.monthKey)) ?? a.sources.find((s) => s.monthKey === 'gas')

function monthly(a) {
  const ef = GRID_EF[a.meta.fy]?.[0] ?? null
  const gcv = gasSource(a)?.gcv ?? null
  const rows = a.monthly.map((m) => {
    const gasMkcal = calc(`${m.month} gas energy`, '{Gas} × {GCV} / 1,000,000', { Gas: [m.gas, 'SCM'], GCV: [gcv, 'kcal/SCM'] }, (v) => (v.Gas * v.GCV) / 1e6, 'Million kcal', 3)
    const energy = calc(`${m.month} total energy`, '({kWh} × 860 / 1,000,000) + {GasE}', { kWh: [m.kwh, 'kWh'], GasE: [gasMkcal.value, 'Million kcal'] }, (v) => (v.kWh * 860) / 1e6 + v.GasE, 'Million kcal', 3)
    const co2 = calc(`${m.month} Scope 2`, '{kWh} × {EF} / 1000', { kWh: [m.kwh, 'kWh'], EF: [ef, 'kg CO2/kWh'] }, (v) => (v.kWh * v.EF) / 1000, 'tCO2', 2)
    return { ...m, gasMkcal, energy, co2 }
  })
  const column = (pick) => stats(rows.map(pick))
  const columns = {
    kwh: column((r) => r.kwh), gas: column((r) => r.gas), gasMkcal: column((r) => r.gasMkcal.value), energy: column((r) => r.energy.value),
    l1: column((r) => r.l1), l2: column((r) => r.l2), l3: column((r) => r.l3),
    diesel: column((r) => r.diesel), lpg: column((r) => r.lpg), fo: column((r) => r.fo), coal: column((r) => r.coal),
  }
  // The specification defines the monthly average as total / 12; missing months are reported separately.
  for (const c of Object.values(columns)) c.average = c.total === null ? null : c.total / 12
  // A month far below the line's usual output is probably a typing slip (88 instead of 15,088). Warning only.
  const warnings = []
  a.meta.lines.forEach((line, i) => {
    const known = rows.map((m) => ({ month: m.month, value: num(m[`l${i + 1}`]) })).filter((x) => x.value !== null)
    const average = known.length ? known.reduce((t, x) => t + x.value, 0) / known.length : 0
    for (const x of known) if (average > 0 && x.value < average * 0.1) warnings.push({ month: x.month, line, value: x.value, average, text: `${x.month}: ${line} output ${fmt(x.value, 0)} MT is below 10 % of the monthly average (${fmt(average, 0)} MT). Check for a typing mistake.` })
  })
  return { rows, columns, warnings }
}

function sources(a, months) {
  const [gridEf, gridSource] = GRID_EF[a.meta.fy] ?? [null, null]
  return a.sources.map((s) => {
    const key = s.monthKey || (s.category === 'grid' ? 'kwh' : s.category === 'gas' && s.unit === 'SCM' ? 'gas' : '')
    const auto = key ? months.columns[key] : null
    // A source linked to the monthly table takes its annual total from there unless a quantity is typed.
    const quantity = num(s.qty) ?? (auto && auto.count === 12 ? auto.total : null)
    const electric = ['grid', 'captive', 'renewable'].includes(s.category)
    const ef = s.category === 'grid' ? gridEf : s.category === 'renewable' ? 0 : num(s.ef)
    const scope = electric ? 2 : 1
    const mkcal = calc(`${s.name}: energy`, '({Qty} × {GCV}) / 1,000,000', { Qty: [quantity, s.unit], GCV: [s.gcv, `kcal/${s.unit}`] }, (v) => (v.Qty * v.GCV) / 1e6, 'Million kcal', 2)
    const toe = calc(`${s.name}: TOE`, '{E} / 10', { E: [mkcal.value, 'Million kcal'] }, (v) => v.E / 10, 'TOE', 2)
    const burnt = quantity === null ? null : quantity - (num(s.qtyRaw) ?? 0)
    // Captive generation is reported but its emissions and energy sit with the fuel that produced it.
    const co2 = s.category === 'captive'
      ? calc(`${s.name}: emissions (counted under fuel)`, '0', {}, () => 0, 'tCO2e')
      : calc(`${s.name}: Scope ${scope} emissions`, '{Qty} × {EF} / 1000', { Qty: [burnt, s.unit], EF: [ef, `kg CO2e/${s.unit}`] }, (v) => (v.Qty * v.EF) / 1000, 'tCO2e', 2)
    const cost = calc(`${s.name}: cost`, '{Qty} × {Rate} / 100,000', { Qty: [quantity, s.unit], Rate: [s.rate, `Rs/${s.unit}`] }, (v) => (v.Qty * v.Rate) / 1e5, 'Rs Lakh', 2)
    // Fuel burnt for power generation or used as raw material is not process heat.
    const heat = electric || quantity === null ? null : Math.max(0, quantity - (num(s.qtyPower) ?? 0) - (num(s.qtyRaw) ?? 0))
    const heatMkcal = heat === null || num(s.gcv) === null ? null : (heat * num(s.gcv)) / 1e6
    const origin = num(s.qty) !== null ? 'Typed in energy sources table' : auto && auto.count === 12 ? `Sum of 12 months, monthly table (${key === 'kwh' ? 'electricity' : key} column)` : auto ? `Monthly table has only ${auto.count} of 12 months` : 'Not entered'
    return { ...s, quantity, origin, ef, efNote: s.category === 'grid' ? `Grid factor set by financial year (${gridSource ?? 'no factor for this year'})` : s.efSource, scope, electric, heatMkcal, mkcal, toe, co2, cost }
  })
}

export function encon(measure, a) {
  const fuel = a.sources.find((s) => s.category === 'gas')
  const elec = num(measure.elecKwh) ?? 0
  const thermal = num(measure.thermalQty) ?? 0
  const none = num(measure.elecKwh) === null && num(measure.thermalQty) === null
  const uom = measure.thermalUom || fuel?.unit || 'SCM'
  const grid = a.sources.find((s) => s.category === 'grid')
  const elecRate = num(measure.elecRate) ?? num(grid?.rate)
  const thermalRate = num(measure.thermalRate) ?? num(fuel?.rate)
  const gcv = num(measure.thermalGcv) ?? num(fuel?.gcv)
  const thermalEf = num(measure.thermalEf) ?? num(fuel?.ef)
  const part = (used, label, expr, inputs, fn, unit) => (used ? calc(label, expr, inputs, fn, unit) : calc(label, '0 (no saving of this type)', {}, () => 0, unit))
  const e = elec !== 0
  const t = thermal !== 0
  const elecCost = part(e, 'Electrical cost saving', '{Units} × {Cost} / 100,000', { Units: [elec, 'kWh/yr'], Cost: [elecRate, 'Rs/kWh'] }, (v) => (v.Units * v.Cost) / 1e5, 'Rs Lakh/yr')
  const thermalCost = part(t, 'Thermal cost saving', '{Units} × {Cost} / 100,000', { Units: [thermal, `${uom}/yr`], Cost: [thermalRate, `Rs/${uom}`] }, (v) => (v.Units * v.Cost) / 1e5, 'Rs Lakh/yr')
  const savings = calc('Total annual saving', '{Elec} + {Thermal}', { Elec: [none ? null : elecCost.value, 'Rs Lakh'], Thermal: [thermalCost.value, 'Rs Lakh'] }, (v) => v.Elec + v.Thermal, 'Rs Lakh/yr')
  const toe = calc('Energy saving', '({kWh} × 860 + {Q} × {GCV}) / 10,000,000', { kWh: [elec, 'kWh'], Q: [thermal, uom], GCV: [t ? gcv : 0, `kcal/${uom}`] }, (v) => (v.kWh * 860 + v.Q * v.GCV) / 1e7, 'TOE/yr', 3)
  const co2 = calc('CO2 reduction', '({kWh} × {EFe} + {Q} × {EFt}) / 1000', { kWh: [elec, 'kWh'], EFe: [e ? GRID_EF[a.meta.fy]?.[0] : 0, 'kg/kWh'], Q: [thermal, uom], EFt: [t ? thermalEf : 0, `kg/${uom}`] }, (v) => (v.kWh * v.EFe + v.Q * v.EFt) / 1000, 'tCO2e/yr')
  const payback = calc('Simple payback', '{Inv} / {Sav} × 12', { Inv: [measure.investment, 'Rs Lakh'], Sav: [savings.value > 0 ? savings.value : null, 'Rs Lakh/yr'] }, (v) => (v.Inv / v.Sav) * 12, 'months', 1)
  return { ...measure, elec, thermal, uom, elecCost, thermalCost, savings, toe, co2, payback }
}

function measures(a) {
  const list = a.encon.filter((m) => m.status === 'accepted').map((m) => encon(m, a))
  const savings = total('Total annual savings', list.map((m) => m.savings), 'Rs Lakh/yr')
  const investment = total('Total investment', list.map((m) => ({ value: num(m.investment) })), 'Rs Lakh')
  const thermalByUom = {}
  for (const m of list) if (m.thermal) thermalByUom[m.uom] = (thermalByUom[m.uom] ?? 0) + m.thermal
  return {
    list, savings, investment,
    elec: list.reduce((s, m) => s + m.elec, 0),
    elecCost: total('Electrical cost savings', list.map((m) => m.elecCost), 'Rs Lakh/yr'),
    thermalCost: total('Thermal cost savings', list.map((m) => m.thermalCost), 'Rs Lakh/yr'),
    thermalText: Object.entries(thermalByUom).map(([u, q]) => `${fmt(q)} ${u}`).join('; ') || '0',
    toe: total('Total energy saving', list.map((m) => m.toe), 'TOE/yr', 3),
    co2: total('Total CO2 reduction', list.map((m) => m.co2), 'tCO2e/yr'),
    payback: calc('Overall simple payback', '{Inv} / {Sav} × 12', { Inv: [investment.value, 'Rs Lakh'], Sav: [savings.value > 0 ? savings.value : null, 'Rs Lakh/yr'] }, (v) => (v.Inv / v.Sav) * 12, 'months', 1),
  }
}

// BEE indirect (heat loss) method on a 1 kg fuel basis.
export function oven(o) {
  const pct = (k) => [o[k], '%']
  const theoretical = calc('Theoretical air', '(11.6 × {C} + 34.8 × ({H} − {O} / 8) + 4.35 × {S}) / 100', { C: pct('c'), H: pct('h'), O: pct('o'), S: pct('s') }, (v) => (11.6 * v.C + 34.8 * (v.H - v.O / 8) + 4.35 * v.S) / 100, 'kg air/kg fuel', 3)
  const excess = calc('Excess air', '{O2} / (21 − {O2}) × 100', { O2: pct('o2') }, (v) => (v.O2 / (21 - v.O2)) * 100, '%')
  const actual = calc('Actual air supplied', '(1 + {EA} / 100) × {TA}', { EA: [excess.value, '%'], TA: [theoretical.value, 'kg/kg'] }, (v) => (1 + v.EA / 100) * v.TA, 'kg/kg fuel', 3)
  const gas = calc('Dry flue gas mass (approx.)', '{AAS} + 1 − 9 × {H} / 100 − {M} / 100', { AAS: [actual.value, 'kg/kg'], H: pct('h'), M: pct('moisture') }, (v) => v.AAS + 1 - (9 * v.H) / 100 - v.M / 100, 'kg/kg fuel', 3)
  const T = { Tf: [o.flueT, '°C'], Ta: [o.ambT, '°C'], GCV: [o.gcv, 'kcal/kg'] }
  const losses = [
    calc('Dry flue gas loss', '{m} × 0.23 × ({Tf} − {Ta}) / {GCV} × 100', { m: [gas.value, 'kg'], ...T }, (v) => (v.m * 0.23 * (v.Tf - v.Ta) * 100) / v.GCV, '%'),
    calc('Loss due to hydrogen in fuel', '9 × {H} / 100 × (584 + 0.45 × ({Tf} − {Ta})) / {GCV} × 100', { H: pct('h'), ...T }, (v) => ((9 * v.H) / 100) * (584 + 0.45 * (v.Tf - v.Ta)) * 100 / v.GCV, '%'),
    calc('Loss due to moisture in fuel', '{M} / 100 × (584 + 0.45 × ({Tf} − {Ta})) / {GCV} × 100', { M: pct('moisture'), ...T }, (v) => (v.M / 100) * (584 + 0.45 * (v.Tf - v.Ta)) * 100 / v.GCV, '%'),
    calc('Loss due to moisture in air', '{AAS} × {Hum} × 0.45 × ({Tf} − {Ta}) / {GCV} × 100', { AAS: [actual.value, 'kg/kg'], Hum: [o.humidity, 'kg/kg air'], ...T }, (v) => (v.AAS * v.Hum * 0.45 * (v.Tf - v.Ta) * 100) / v.GCV, '%'),
    calc('Incomplete combustion (CO) loss', '{CO} / ({CO} + {CO2}) × {C} / 100 × 5654 / {GCV} × 100', { CO: pct('co'), CO2: pct('co2'), C: pct('c'), GCV: T.GCV }, (v) => (v.CO / (v.CO + v.CO2)) * (v.C / 100) * 5654 * 100 / v.GCV, '%'),
    calc('Surface radiation and convection (measured)', '{L}', { L: pct('surface') }, (v) => v.L, '%'),
    calc('Openings loss (measured)', '{L}', { L: pct('openings') }, (v) => v.L, '%'),
    calc('Other losses: conveyor, exhaust, unaccounted', '{L}', { L: pct('other') }, (v) => v.L, '%'),
  ]
  const lossTotal = total('Total losses', losses, '%')
  const efficiency = calc('Oven efficiency (indirect)', '100 − {Losses}', { Losses: [lossTotal.value, '%'] }, (v) => 100 - v.Losses, '%')
  const gap = calc('Gap to benchmark', '{Bench} − {Eff}', { Bench: pct('benchmark'), Eff: [efficiency.value, '%'] }, (v) => v.Bench - v.Eff, 'percentage points')
  return { theoretical, excess, actual, gas, losses, lossTotal, efficiency, gap }
}

function maintenance(a) {
  const ul = num(a.pm.ul)
  const ll = num(a.pm.ll)
  const readings = a.pm.readings.map((r) => {
    const i = num(r.current)
    const flag = i === null || ul === null || ll === null ? '' : i > ul ? 'Above UL' : i < ll ? 'Below LL' : ''
    return { ...r, flag }
  })
  const logged = Object.fromEntries(['current', 'kw', 'pf', 'vthd', 'ithd', 'voltage'].map((k) => [k, stats(a.pm.readings.map((r) => r[k]))]))
  const kwh = calc('Logged energy', '{kW} × {Hours}', { kW: [logged.kw.average, 'kW average'], Hours: [a.pm.hours, 'h'] }, (v) => v.kW * v.Hours, 'kWh', 1)
  return { readings, breaches: readings.filter((r) => r.flag), logged, kwh }
}

function power(a) {
  const p = a.power
  const kva = calc('Apparent power', '{kW} / {PF}', { kW: [p.kw, 'kW'], PF: [p.pfOld, ''] }, (v) => v.kW / v.PF, 'kVA')
  const kvar = calc('Reactive power', 'sqrt({kVA}² − {kW}²)', { kVA: [kva.value, 'kVA'], kW: [p.kw, 'kW'] }, (v) => Math.sqrt(v.kVA ** 2 - v.kW ** 2), 'kvar')
  const needed = calc('Capacitor required', '{kW} × (tan(arccos {Old}) − tan(arccos {New}))', { kW: [p.kw, 'kW'], Old: [p.pfOld, ''], New: [p.pfNew, ''] }, (v) => (v.Old > 0 && v.New >= v.Old && v.New <= 1 ? v.kW * (Math.tan(Math.acos(v.Old)) - Math.tan(Math.acos(v.New))) : NaN), 'kvar')
  const threePhase = calc('Three-phase active power', '√3 × {V} × {I} × {PF} / 1000', { V: [p.voltage, 'V'], I: [p.current, 'A'], PF: [p.pfOld, ''] }, (v) => (Math.sqrt(3) * v.V * v.I * v.PF) / 1000, 'kW')
  return { kva, kvar, needed, threePhase }
}

// Per-machine emissions, mass balance (MFA) and gate-to-gate LCA, before and after accepted measures.
function machineDetail(m, a, accepted, gridEf, gasEf) {
  const co2 = calc(`${m.name}: emissions`, '({kWh} × {EFe} + {Gas} × {EFg}) / 1000', { kWh: [m.kwh, 'kWh'], EFe: [gridEf, 'kg/kWh'], Gas: [m.gas, 'SCM'], EFg: [gasEf, 'kg/SCM'] }, (v) => (v.kWh * v.EFe + v.Gas * v.EFg) / 1000, 'tCO2e')
  const hasMass = [m.mfaIn, m.mfaOut, m.mfaWaste].some((v) => num(v) !== null)
  let mfa = null
  if (hasMass) {
    const unaccounted = calc(`${m.name}: unaccounted mass`, '{In} − {Out} − {Waste}', { In: [m.mfaIn, 'MT'], Out: [m.mfaOut, 'MT'], Waste: [m.mfaWaste, 'MT'] }, (v) => v.In - v.Out - v.Waste, 'MT')
    mfa = { unaccounted, closure: calc(`${m.name}: unaccounted share`, '{U} / {In} × 100', { U: [unaccounted.value, 'MT'], In: [m.mfaIn, 'MT'] }, (v) => (v.U / v.In) * 100, '%') }
  }
  // Utilities carry no product mass, so plant saleable output is the basis for their per-tonne results.
  const own = num(m.mfaOut)
  const B = [own ?? num(a.company.output), 'MT']
  const basis = own === null ? 'plant saleable output' : 'machine output'
  const E = [m.energy.value, 'Million kcal']
  const mine = accepted.filter((x) => x.equipment === m.name)
  const saved = (k) => mine.reduce((s, x) => s + (x[k].value ?? 0), 0)
  const lca = {
    basis,
    energy: calc(`${m.name}: energy per MT`, '{E} / {B}', { E, B }, (v) => v.E / v.B, 'Million kcal/MT', 5),
    toe: calc(`${m.name}: TOE per MT`, '{E} / 10 / {B}', { E, B }, (v) => v.E / 10 / v.B, 'TOE/MT', 6),
    mj: calc(`${m.name}: MJ per MT`, '{E} × 4186.8 / {B}', { E, B }, (v) => (v.E * 4186.8) / v.B, 'MJ/MT', 2),
    tco2: calc(`${m.name}: tCO2e per MT`, '{C} / {B}', { C: [co2.value, 'tCO2e'], B }, (v) => v.C / v.B, 'tCO2e/MT', 5),
    kg: calc(`${m.name}: kg CO2e per MT`, '{C} × 1000 / {B}', { C: [co2.value, 'tCO2e'], B }, (v) => (v.C * 1000) / v.B, 'kg CO2e/MT', 2),
    after: calc(`${m.name}: kg CO2e per MT after accepted measures`, '({C} − {Saved}) × 1000 / {B}', { C: [co2.value, 'tCO2e'], Saved: [saved('co2'), 'tCO2e'], B }, (v) => ((v.C - v.Saved) * 1000) / v.B, 'kg CO2e/MT', 2),
    energyAfter: m.energy.value === null ? null : m.energy.value - saved('toe') * 10,
    measures: mine.map((x) => x.title),
  }
  return { ...m, co2, mfa, lca }
}

// Form 3: action taken on the measures recommended in the previous audit.
function previous(a, list) {
  const rate = (category) => list.find((s) => s.category === category)?.rate
  return (a.previous ?? []).map((p) => {
    const acted = num(p.actualElec) !== null || num(p.actualThermal) !== null
    const achieved = acted ? calc(`${p.measure}: achieved saving`, '({kWh} × {Re} + {Gas} × {Rg}) / 100,000', { kWh: [num(p.actualElec) ?? 0, 'kWh'], Re: [rate('grid'), 'Rs/kWh'], Gas: [num(p.actualThermal) ?? 0, 'SCM'], Rg: [rate('gas'), 'Rs/SCM'] }, (v) => (v.kWh * v.Re + v.Gas * v.Rg) / 1e5, 'Rs Lakh/yr') : null
    const realisation = achieved && num(p.estSaving) ? calc(`${p.measure}: realisation`, '{A} / {E} × 100', { A: [achieved.value, 'Rs Lakh'], E: [p.estSaving, 'Rs Lakh'] }, (v) => (v.A / v.E) * 100, '%', 1) : null
    return { ...p, achieved, realisation }
  })
}

// Cross-checks between independently entered figures.
function reconcile(a, r) {
  const row = (item, referenceLabel, reference, checkedLabel, checked, unit) => ({
    item, referenceLabel, reference, checkedLabel, checked, unit,
    difference: reference === null || checked === null ? null : reference - checked,
    percent: reference === null || checked === null || !reference ? null : ((reference - checked) / reference) * 100,
  })
  const qty = (category) => r.sources.find((s) => s.category === category)?.quantity ?? null
  const add = (k) => sum(a.machines.map((m) => num(m[k])))
  return [
    row('Electricity allocated to machines', 'Plant total', qty('grid'), 'Sum of machines', add('kwh'), 'kWh'),
    row('Gas allocated to machines', 'Plant total', qty('gas'), 'Sum of machines', add('gas'), 'SCM'),
    row('Monthly electricity against annual source', 'Annual source', qty('grid'), 'Sum of months', r.months.columns.kwh.total, 'kWh'),
    row('Monthly gas against annual source', 'Annual source', qty('gas'), 'Sum of months', r.months.columns.gas.total, 'SCM'),
    row('Line production (last line) against saleable output', 'Saleable output', num(a.company.output), `Sum of months, ${a.meta.lines[2]}`, r.months.columns.l3.total, 'MT'),
    row('Scope 1 + 2 against source emissions', 'Scope total', r.emissions.value, 'Sum of sources', sum(r.sources.filter((s) => s.category !== 'captive').map((s) => s.co2.value)), 'tCO2e'),
  ]
}

// Performance gaps read directly from computed results.
function gaps(a, r) {
  const list = []
  if (r.oven.gap.value > 0) list.push(`${a.oven.name}: efficiency ${fmt(r.oven.efficiency.value, 1)} % is ${fmt(r.oven.gap.value, 1)} points below the benchmark.`)
  const under = r.motors.filter((m) => m.band === 'Under Loading')
  if (under.length) list.push(`${under.length} motor(s) under 70 % motor load: ${under.map((m) => m.name).join(', ')}.`)
  const power = r.reconciliation[0]
  if (power.percent !== null && Math.abs(power.percent) > 5) list.push(`${fmt(power.percent, 1)} % of plant electricity is not allocated to listed machines.`)
  if (num(a.power.pfOld) !== null && num(a.power.pfOld) < num(a.power.pfNew)) list.push(`Power factor ${a.power.pfOld} is below the target of ${a.power.pfNew}.`)
  if (r.pm.breaches.length) list.push(`${r.pm.breaches.length} current readings on ${a.pm.machine} are outside the UL/LL band.`)
  const top = r.machines.find((m) => m.highest)
  if (top) list.push(`${top.name} is the highest energy consumer (${fmt(top.share.value, 1)} % of listed machines).`)
  return list
}

export function compute(a) {
  const months = monthly(a)
  const list = sources(a, months)
  const counted = list.filter((s) => s.category !== 'captive')
  const mkcal = total('Total energy', counted.map((s) => s.mkcal), 'Million kcal')
  const toe = calc('Total energy in TOE', '{E} / 10', { E: [mkcal.value, 'Million kcal'] }, (v) => v.E / 10, 'TOE')
  // Share of each energy source in the total, for the dashboard and the report.
  const energySplit = mkcal.value ? counted.filter((s) => s.mkcal.value !== null && s.mkcal.value > 0).map((s) => ({ name: s.electric ? 'Electricity' : s.unit === 'SCM' ? 'Gas' : s.name.replace(/\s*\(.*\)$/, ''), mkcal: s.mkcal.value }))
    .reduce((list, x) => { const hit = list.find((y) => y.name === x.name); if (hit) hit.mkcal += x.mkcal; else list.push({ ...x }); return list }, [])
    .map((x) => ({ ...x, percent: (x.mkcal / mkcal.value) * 100 })).sort((x, y) => y.percent - x.percent) : []
  const scope1 = total('Scope 1', list.filter((s) => s.scope === 1).map((s) => s.co2), 'tCO2e')
  const scope2 = total('Scope 2 (location-based)', list.filter((s) => s.scope === 2).map((s) => s.co2), 'tCO2e')
  const emissions = calc('Scope 1 + Scope 2', '{S1} + {S2}', { S1: [scope1.value, 'tCO2e'], S2: [scope2.value, 'tCO2e'] }, (v) => v.S1 + v.S2, 'tCO2e')
  const scope3Rows = (a.scope3 ?? []).map((r) => ({
    ...r, estimate: r.status !== 'Verified', co2: calc(`${r.activity || r.category}: Scope 3`, '{Qty} × {EF} / 1000', { Qty: [r.quantity, r.unit], EF: [r.ef, `kg CO2e/${r.unit}`] }, (v) => (v.Qty * v.EF) / 1000, 'tCO2e'),
  }))
  const scope3 = scope3Rows.length ? total('Scope 3', scope3Rows.map((r) => r.co2), 'tCO2e')
    : { label: 'Scope 3', unit: 'tCO2e', dp: 2, value: null, formula: 'No activity data entered', substitution: VERIFY, optional: true }
  const byCategory = {}
  for (const r of scope3Rows) if (r.co2.value !== null) byCategory[r.category] = (byCategory[r.category] ?? 0) + r.co2.value
  // Scope 3 is an estimate shown on its own: purchased materials, inbound freight and everything else.
  const scope3Group = (category) => (/^1 /.test(category) ? 'Purchased materials' : /^4 /.test(category) ? 'Inbound freight' : 'Other')
  const scope3Split = {}
  for (const row of scope3Rows) if (row.co2.value !== null) scope3Split[scope3Group(row.category)] = (scope3Split[scope3Group(row.category)] ?? 0) + row.co2.value
  const allScopes = calc('Total Scope 1 + 2 + 3', '{S12} + {S3}', { S12: [emissions.value, 'tCO2e'], S3: [scope3.value, 'tCO2e'] }, (v) => v.S12 + v.S3, 'tCO2e')
  if (!scope3Rows.length) allScopes.optional = true
  const cost = total('Total energy cost', counted.map((s) => s.cost), 'Rs Lakh')
  const output = [a.company.output, 'MT']
  const PN = { P: 'saleable output, step 1' }
  const gridSrc = list.find((x) => x.category === 'grid')
  const kwhNote = gridSrc ? gridSrc.origin.toLowerCase() : ''
  const electricity = total('Total electricity', counted.filter((s) => s.electric).map((s) => ({ value: s.quantity })), 'kWh', 0)
  const sec = {
    toe: calc('SEC', '{TOE} / {P}', { TOE: [toe.value, 'TOE'], P: output }, (v) => v.TOE / v.P, 'TOE/MT', 4, { TOE: 'total energy, energy sources', ...PN }),
    electrical: calc('Electrical SEC', '{kWh} / {P}', { kWh: [electricity.value, 'kWh'], P: output }, (v) => v.kWh / v.P, 'kWh/MT', 2, { kWh: kwhNote, ...PN }),
    kcalKg: calc('Overall SEC', '{E} × 1,000,000 / ({P} × 1000)', { E: [mkcal.value, 'Million kcal'], P: output }, (v) => (v.E * 1e6) / (v.P * 1000), 'kcal/kg', 2, { E: 'total energy, energy sources', ...PN }),
    thermal: calc('Thermal SEC (process heat only)', '{E} × 1,000,000 / ({P} × 1000)', { E: [sum(list.filter((s) => !s.electric).map((s) => s.heatMkcal)), 'Million kcal'], P: output }, (v) => (v.E * 1e6) / (v.P * 1000), 'kcal/kg', 2, { E: 'process heat from fuels, energy sources', ...PN }),
    intensity: calc('Carbon intensity', '{CO2} / {P}', { CO2: [emissions.value, 'tCO2e'], P: output }, (v) => v.CO2 / v.P, 'tCO2e/MT', 4, { CO2: 'Scope 1 + Scope 2', ...PN }),
  }
  const utilisation = calc('Capacity utilisation', '{Actual} / {Rated} × 100', { Actual: [a.company.output, 'MT/yr'], Rated: [a.company.rated, 'MT/yr'] }, (v) => (v.Actual / v.Rated) * 100, '%', 1, { Actual: 'saleable output, step 1', Rated: 'rated capacity, step 1' })
  const baseline = calc('Change against baseline', '({Now} − {Base}) / {Base} × 100', { Now: [emissions.value, 'tCO2e'], Base: [a.company.baseline, 'tCO2e'] }, (v) => ((v.Now - v.Base) / v.Base) * 100, '%', 1)

  const gasGcv = gasSource(a)?.gcv ?? null
  const machineEnergy = a.machines.map((m) => calc(`${m.name}: energy`, '({kWh} × 860 + {Gas} × {GCV}) / 1,000,000', { kWh: [m.kwh, 'kWh'], Gas: [m.gas, 'SCM'], GCV: [num(m.gas) === 0 ? 0 : gasGcv, 'kcal/SCM'] }, (v) => (v.kWh * 860 + v.Gas * v.GCV) / 1e6, 'Million kcal'))
  const machineTotal = total('Combined machine energy', machineEnergy, 'Million kcal')
  const top = Math.max(...machineEnergy.map((e) => e.value ?? -1))
  const machines = a.machines.map((m, i) => ({
    ...m, energy: machineEnergy[i], highest: machineEnergy[i].value === top,
    share: calc(`${m.name}: share`, '{E} / {T} × 100', { E: [machineEnergy[i].value, 'Million kcal'], T: [machineTotal.value, 'Million kcal'] }, (v) => (v.E / v.T) * 100, '%', 1),
  }))
  const measureList = measures(a)
  const gridEf = GRID_EF[a.meta.fy]?.[0] ?? null
  const gasEf = a.sources.find((s) => s.category === 'gas')?.ef
  const detail = machines.map((m) => machineDetail(m, a, measureList.list, gridEf, gasEf))
  const lineSec = a.meta.lines.map((name, i) => {
    const own = a.machines.filter((m) => m.line === name)
    const production = months.columns[`l${i + 1}`].total
    if (!own.length) return { name, production, electrical: null, thermal: null }
    const add = (k) => sum(own.map((m) => num(m[k])))
    return {
      name, production,
      electrical: calc(`${name}: electrical SEC`, '{kWh} / {P}', { kWh: [add('kwh'), 'kWh'], P: [production, 'MT'] }, (v) => v.kWh / v.P, 'kWh/MT'),
      thermal: calc(`${name}: thermal SEC`, '{Gas} × {GCV} / ({P} × 1000)', { Gas: [add('gas'), 'SCM'], GCV: [add('gas') === 0 ? 0 : gasGcv, 'kcal/SCM'], P: [production, 'MT'] }, (v) => (v.Gas * v.GCV) / (v.P * 1000), 'kcal/kg'),
    }
  })
  const motors = a.motors.map((m) => {
    // Simple loading compares input kW with the nameplate, which is OUTPUT power, so it overstates the load.
    const loading = calc(`${m.name}: electrical loading (simple)`, '{Active} / {Rated} × 100', { Active: [m.active, 'kW'], Rated: [m.rated, 'kW'] }, (v) => (v.Active / v.Rated) * 100, '%', 1)
    const hasEff = num(m.efficiency) !== null
    // BEE method: the power the motor draws at full load is rated kW / efficiency.
    const fullLoad = hasEff ? calc(`${m.name}: full-load input power`, '{Rated} / ({Eff} / 100)', { Rated: [m.rated, 'kW'], Eff: [m.efficiency, '%'] }, (v) => v.Rated / (v.Eff / 100), 'kW', 2) : null
    const bee = hasEff ? calc(`${m.name}: motor load (BEE method)`, '{Active} / {Full} × 100', { Active: [m.active, 'kW'], Full: [fullLoad.value, 'kW'] }, (v) => (v.Active / v.Full) * 100, '%', 1) : null
    const band = loadingRemark((bee ?? loading).value)
    return { ...m, loading, fullLoad, bee, band, remark: band && !hasEff ? `${band} (efficiency not given, simple loading used)` : band }
  })

  const perMT = (label, value, unit) => calc(`${label} per MT`, '{Q} / {P}', { Q: [value, unit], P: output }, (v) => v.Q / v.P, `${unit}/MT`, 3)
  const gwp = calc('Global warming potential (gate-to-gate energy)', '{CO2} × 1000 / {P}', { CO2: [emissions.value, 'tCO2e'], P: output }, (v) => (v.CO2 * 1000) / v.P, 'kg CO2e/MT')
  const lca = {
    inventory: counted.map((s) => perMT(s.name, s.quantity, s.unit)),
    gwp,
    ced: calc('Cumulative energy demand (site energy)', '{E} × 4186.8 / {P}', { E: [mkcal.value, 'Million kcal'], P: output }, (v) => (v.E * 4186.8) / v.P, 'MJ/MT'),
    hotspot: [...counted].filter((s) => s.co2.value !== null).sort((x, y) => y.co2.value - x.co2.value)[0]?.name ?? '',
  }

  const baselineSec = calc('SEC change against baseline', '({Now} − {Base}) / {Base} × 100', { Now: [sec.toe.value, 'TOE/MT'], Base: [a.company.baselineSec, 'TOE/MT'] }, (v) => ((v.Now - v.Base) / v.Base) * 100, '%', 1)
  const result = {
    months, sources: list, mkcal, toe, scope1, scope2, emissions, scope3, scope3Rows, scope3Split, energySplit, byCategory, allScopes, cost, electricity, sec, utilisation, baseline, baselineSec,
    machines: detail, machineTotal, lineSec, motors, oven: oven(a.oven), pm: maintenance(a), power: power(a), encon: measureList, lca,
    previous: previous(a, list),
  }
  result.reconciliation = reconcile(a, result)
  result.gaps = gaps(a, result)
  result.missing = missing(result)
  return result
}

// Every calculation that could not be completed, so the report can stay a draft.
function missing(result) {
  const found = new Set()
  const walk = (x) => {
    if (!x || typeof x !== 'object') return
    if ('formula' in x && 'value' in x) { if (x.value === null && !x.optional) found.add(x.label) }
    else Object.values(x).forEach(walk)
  }
  walk(result)
  return [...found]
}

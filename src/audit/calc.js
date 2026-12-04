// Deterministic audit calculations. Pure functions. A missing input gives value null, shown as [DUMMY].
export const DUMMY = '[DUMMY]'
export const GRID_EF = { '2025-26': [0.675, 'CEA CO2 Baseline Database v22.0'], '2024-25': [0.71, 'CEA CO2 Baseline Database v21.0'] }

export const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null
  const n = Number(String(v).replaceAll(',', ''))
  return Number.isFinite(n) ? n : null
}
export const fmt = (v, dp = 2) => (v === null || v === undefined ? DUMMY : v.toLocaleString('en-IN', { maximumFractionDigits: dp }))

// `expr` names its inputs in braces; `inputs` maps each name to [value, unit].
export function calc(label, expr, inputs, fn, unit, dp = 2) {
  const values = Object.fromEntries(Object.entries(inputs).map(([k, [v]]) => [k, num(v)]))
  const raw = Object.values(values).some((v) => v === null) ? null : fn(values)
  const value = Number.isFinite(raw) ? raw : null
  return {
    label, unit, dp, value,
    formula: expr.replace(/[{}]/g, ''),
    substitution: expr.replace(/\{(.*?)\}/g, (_, k) => `${fmt(values[k], 4)}${inputs[k][1] ? ` ${inputs[k][1]}` : ''}`),
  }
}

const sum = (list) => (list.length && list.every((v) => v !== null) ? list.reduce((a, b) => a + b, 0) : null)
const total = (label, items, unit, dp = 2) => {
  const value = sum(items.map((i) => i.value))
  return { label, unit, dp, value, formula: `Sum of ${items.length} items`, substitution: items.map((i) => fmt(i.value, dp)).join(' + ') || DUMMY }
}

export const stats = (values) => {
  const known = values.map(num).filter((v) => v !== null)
  if (!known.length) return { total: null, average: null, min: null, max: null, count: 0 }
  const t = known.reduce((a, b) => a + b, 0)
  return { total: t, average: t / known.length, min: Math.min(...known), max: Math.max(...known), count: known.length }
}

export const loadingRemark = (pct) => (pct === null ? DUMMY : pct < 70 ? 'Under Loading' : pct <= 85 ? 'Sufficient Loading' : 'Optimal or High Loading')

function monthly(a) {
  const ef = GRID_EF[a.meta.fy]?.[0] ?? null
  const rows = a.monthly.map((m) => {
    const gasMkcal = calc(`${m.month} gas energy`, '{Gas} × 0.252', { Gas: [m.gas, 'MMBTU'] }, (v) => v.Gas * 0.252, 'Million kcal', 3)
    const energy = calc(`${m.month} total energy`, '({kWh} × 860 / 1,000,000) + {GasE}', { kWh: [m.kwh, 'kWh'], GasE: [gasMkcal.value, 'Million kcal'] }, (v) => (v.kWh * 860) / 1e6 + v.GasE, 'Million kcal', 3)
    const co2 = calc(`${m.month} Scope 2`, '{kWh} × {EF} / 1000', { kWh: [m.kwh, 'kWh'], EF: [ef, 'kg CO2/kWh'] }, (v) => (v.kWh * v.EF) / 1000, 'tCO2', 2)
    return { ...m, gasMkcal, energy, co2 }
  })
  const column = (pick) => stats(rows.map(pick))
  const columns = {
    kwh: column((r) => r.kwh), gas: column((r) => r.gas), gasMkcal: column((r) => r.gasMkcal.value), energy: column((r) => r.energy.value),
    l1: column((r) => r.l1), l2: column((r) => r.l2), l3: column((r) => r.l3),
  }
  // The specification defines the monthly average as total / 12; missing months are reported separately.
  for (const c of Object.values(columns)) c.average = c.total === null ? null : c.total / 12
  return { rows, columns }
}

function sources(a, months) {
  const [gridEf, gridSource] = GRID_EF[a.meta.fy] ?? [null, null]
  return a.sources.map((s) => {
    const auto = s.category === 'grid' ? months.columns.kwh : s.category === 'gas' && s.unit === 'MMBTU' ? months.columns.gas : null
    // Grid electricity and pipeline gas come from the monthly table unless a quantity is typed here.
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
    return { ...s, quantity, ef, efNote: s.category === 'grid' ? gridSource : s.efSource, scope, electric, mkcal, toe, co2, cost }
  })
}

export function encon(measure, a) {
  const fuel = a.sources.find((s) => s.category === 'gas')
  const elec = num(measure.elecKwh) ?? 0
  const thermal = num(measure.thermalQty) ?? 0
  const none = num(measure.elecKwh) === null && num(measure.thermalQty) === null
  const uom = measure.thermalUom || fuel?.unit || 'MMBTU'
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
  const needed = calc('Capacitor required', '{kW} × (tan(arccos {Old}) − tan(arccos {New}))', { kW: [p.kw, 'kW'], Old: [p.pfOld, ''], New: [p.pfNew, ''] }, (v) => v.kW * (Math.tan(Math.acos(v.Old)) - Math.tan(Math.acos(v.New))), 'kvar')
  const threePhase = calc('Three-phase active power', '√3 × {V} × {I} × {PF} / 1000', { V: [p.voltage, 'V'], I: [p.current, 'A'], PF: [p.pfOld, ''] }, (v) => (Math.sqrt(3) * v.V * v.I * v.PF) / 1000, 'kW')
  return { kva, kvar, needed, threePhase }
}

export function compute(a) {
  const months = monthly(a)
  const list = sources(a, months)
  const counted = list.filter((s) => s.category !== 'captive')
  const mkcal = total('Total energy', counted.map((s) => s.mkcal), 'Million kcal')
  const toe = calc('Total energy in TOE', '{E} / 10', { E: [mkcal.value, 'Million kcal'] }, (v) => v.E / 10, 'TOE')
  const scope1 = total('Scope 1', list.filter((s) => s.scope === 1).map((s) => s.co2), 'tCO2e')
  const scope2 = total('Scope 2 (location-based)', list.filter((s) => s.scope === 2).map((s) => s.co2), 'tCO2e')
  const emissions = calc('Scope 1 + Scope 2', '{S1} + {S2}', { S1: [scope1.value, 'tCO2e'], S2: [scope2.value, 'tCO2e'] }, (v) => v.S1 + v.S2, 'tCO2e')
  const cost = total('Total energy cost', counted.map((s) => s.cost), 'Rs Lakh')
  const output = [a.company.output, 'MT']
  const electricity = total('Total electricity', counted.filter((s) => s.electric).map((s) => ({ value: s.quantity })), 'kWh', 0)
  const sec = {
    toe: calc('SEC', '{TOE} / {P}', { TOE: [toe.value, 'TOE'], P: output }, (v) => v.TOE / v.P, 'TOE/MT', 4),
    electrical: calc('Electrical SEC', '{kWh} / {P}', { kWh: [electricity.value, 'kWh'], P: output }, (v) => v.kWh / v.P, 'kWh/MT'),
    thermal: calc('Thermal SEC', '{E} × 1,000,000 / ({P} × 1000)', { E: [sum(list.filter((s) => !s.electric).map((s) => s.mkcal.value)), 'Million kcal'], P: output }, (v) => (v.E * 1e6) / (v.P * 1000), 'kcal/kg'),
    intensity: calc('Carbon intensity', '{CO2} / {P}', { CO2: [emissions.value, 'tCO2e'], P: output }, (v) => v.CO2 / v.P, 'tCO2e/MT', 4),
  }
  const utilisation = calc('Capacity utilisation', '{Actual} / {Rated} × 100', { Actual: [a.company.output, 'MT/yr'], Rated: [a.company.rated, 'MT/yr'] }, (v) => (v.Actual / v.Rated) * 100, '%', 1)
  const baseline = calc('Change against baseline', '({Now} − {Base}) / {Base} × 100', { Now: [emissions.value, 'tCO2e'], Base: [a.company.baseline, 'tCO2e'] }, (v) => ((v.Now - v.Base) / v.Base) * 100, '%', 1)

  const machineEnergy = a.machines.map((m) => calc(`${m.name}: energy`, '({kWh} × 860 + {Gas} × 252,000) / 1,000,000', { kWh: [m.kwh, 'kWh'], Gas: [m.gas, 'MMBTU'] }, (v) => (v.kWh * 860 + v.Gas * 252000) / 1e6, 'Million kcal'))
  const machineTotal = total('Combined machine energy', machineEnergy, 'Million kcal')
  const top = Math.max(...machineEnergy.map((e) => e.value ?? -1))
  const machines = a.machines.map((m, i) => ({
    ...m, energy: machineEnergy[i], highest: machineEnergy[i].value === top,
    share: calc(`${m.name}: share`, '{E} / {T} × 100', { E: [machineEnergy[i].value, 'Million kcal'], T: [machineTotal.value, 'Million kcal'] }, (v) => (v.E / v.T) * 100, '%', 1),
  }))
  const motors = a.motors.map((m) => {
    const loading = calc(`${m.name}: loading`, '{Active} / {Rated} × 100', { Active: [m.active, 'kW'], Rated: [m.rated, 'kW'] }, (v) => (v.Active / v.Rated) * 100, '%', 1)
    const corrected = num(m.efficiency) === null ? null : calc(`${m.name}: efficiency-corrected loading`, '{Active} / ({Rated} / ({Eff} / 100)) × 100', { Active: [m.active, 'kW'], Rated: [m.rated, 'kW'], Eff: [m.efficiency, '%'] }, (v) => (v.Active / (v.Rated / (v.Eff / 100))) * 100, '%', 1)
    return { ...m, loading, corrected, remark: loadingRemark(loading.value) }
  })

  const perMT = (label, value, unit) => calc(`${label} per MT`, '{Q} / {P}', { Q: [value, unit], P: output }, (v) => v.Q / v.P, `${unit}/MT`, 3)
  const gwp = calc('Global warming potential (gate-to-gate energy)', '{CO2} × 1000 / {P}', { CO2: [emissions.value, 'tCO2e'], P: output }, (v) => (v.CO2 * 1000) / v.P, 'kg CO2e/MT')
  const lca = {
    inventory: counted.map((s) => perMT(s.name, s.quantity, s.unit)),
    gwp,
    ced: calc('Cumulative energy demand (site energy)', '{E} × 4186.8 / {P}', { E: [mkcal.value, 'Million kcal'], P: output }, (v) => (v.E * 4186.8) / v.P, 'MJ/MT'),
    hotspot: [...counted].filter((s) => s.co2.value !== null).sort((x, y) => y.co2.value - x.co2.value)[0]?.name ?? DUMMY,
  }

  const result = {
    months, sources: list, mkcal, toe, scope1, scope2, emissions, cost, electricity, sec, utilisation, baseline,
    machines, machineTotal, motors, oven: oven(a.oven), pm: maintenance(a), power: power(a), encon: measures(a), lca,
  }
  result.missing = missing(result)
  return result
}

// Every calculation that could not be completed, so the report can stay a draft.
function missing(result) {
  const found = new Set()
  const walk = (x) => {
    if (!x || typeof x !== 'object') return
    if ('formula' in x && 'value' in x) { if (x.value === null) found.add(x.label) }
    else Object.values(x).forEach(walk)
  }
  walk(result)
  return [...found]
}

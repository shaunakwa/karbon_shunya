// Machine second life and returned material. Pure functions; every number uses calc() so the formula and inputs show.
import { GRID_EF, VERIFY, calc, num } from '../audit/calc.js'

export const SECOND_LIFE_CONDITIONS = ['Good', 'Fair', 'Poor']
export const SECOND_LIFE_STATUS = ['Being replaced', 'Under-used', 'Spare']
export const RETURN_USES = ['Reused directly at this plant', 'Sent to another plant for remelting']
export const REMELT = RETURN_USES[1]

const filled = (v) => String(v ?? '').trim() !== ''
const positive = (v) => num(v) !== null && num(v) > 0

// Rules are tried in this order; the first that fits is the one shown.
export const SECOND_LIFE_RULES = [
  'Rule 1: condition is Poor',
  'Rule 2: refrigerant present and running hours are above break-even',
  'Rule 3: running hours are below break-even',
  'Rule 4: running hours are above break-even and a resale value is entered',
  'Rule 5: none of the rules above fits',
]

export function secondLife(row, fy) {
  const [gridEf, gridSource] = GRID_EF[fy] ?? [null, null]
  const old = num(row.oldEff), fresh = num(row.newEff)
  // 1/old − 1/new with efficiencies as fractions; zero or negative gain makes the result unusable, so it is flagged.
  const gain = old > 0 && fresh > 0 ? 1 / (old / 100) - 1 / (fresh / 100) : null
  const outputKw = calc('Output power', '{rated} × {load} / 100', { rated: [row.rated, 'kW'], load: [row.load, '%'] }, (v) => (v.rated * v.load) / 100, 'kW')
  const extraKwh = calc('Extra energy if kept running', '{outkW} × {hours} × (1/{old} − 1/{new})',
    { outkW: [outputKw.value, 'kW'], hours: [row.hours, 'h/yr'], old: [old === null ? null : old / 100, ''], new: [fresh === null ? null : fresh / 100, ''] },
    (v) => (gain > 0 ? v.outkW * v.hours * (1 / v.old - 1 / v.new) : NaN), 'kWh/yr', 1)
  const extraCo2 = calc('Extra CO2 if kept running', '{kWh} × {EF} / 1000', { kWh: [extraKwh.value, 'kWh/yr'], EF: [gridEf, `kg/kWh (${gridSource ?? 'no factor for this year'})`] }, (v) => (v.kWh * v.EF) / 1000, 'tCO2e/yr', 3)
  const breakEven = calc('Break-even running hours', '{embodied} / ({outkW} × (1/{old} − 1/{new}) × {EF})',
    { embodied: [row.embodied, 'kg CO2e'], outkW: [outputKw.value, 'kW'], old: [old === null ? null : old / 100, ''], new: [fresh === null ? null : fresh / 100, ''], EF: [gridEf, 'kg/kWh'] },
    (v) => (gain > 0 ? v.embodied / (v.outkW * gain * v.EF) : NaN), 'h/yr', 0)
  // Carbon avoided in year 1 = embodied carbon of a new machine not made, less the extra CO2 of running the old one.
  const avoided = calc('Carbon avoided (year 1)', '{embodied} / 1000 − {extra}', { embodied: [row.embodied, 'kg CO2e'], extra: [extraCo2.value, 'tCO2e/yr'] }, (v) => v.embodied / 1000 - v.extra, 'tCO2e', 3)
  return { outputKw, extraKwh, extraCo2, breakEven, avoided, ...recommend(row, breakEven.value), gainOk: gain === null || gain > 0 }
}

function recommend(row, breakEven) {
  const refrigerant = row.refrigerant === 'Yes'
  const hours = num(row.hours)
  if (row.condition === 'Poor') return { recommendation: refrigerant ? 'Recycle, recover refrigerant first' : 'Recycle', rule: SECOND_LIFE_RULES[0] }
  if (breakEven === null || hours === null) return { recommendation: '', rule: '' }
  if (refrigerant && hours > breakEven) return { recommendation: 'Recycle, recover refrigerant', rule: SECOND_LIFE_RULES[1] }
  if (hours < breakEven) return { recommendation: 'Reuse: keep as standby spare or low-duty use', rule: SECOND_LIFE_RULES[2] }
  if (positive(row.resale)) return { recommendation: 'Resell', rule: SECOND_LIFE_RULES[3] }
  return { recommendation: 'Refurbish or recycle, review with maintenance', rule: SECOND_LIFE_RULES[4] }
}

export function secondLifeAll(rows, fy) {
  const list = (rows ?? []).map((row) => ({ row, ...secondLife(row, fy) }))
  const add = (key) => (list.length && list.every((x) => x[key].value !== null) ? list.reduce((a, x) => a + x[key].value, 0) : null)
  return { list, extraKwh: add('extraKwh'), extraCo2: add('extraCo2'), avoided: add('avoided') }
}

// ---- Returned material ----
export function returned(row) {
  const warnings = []
  const missing = []
  const remelt = row.use === REMELT
  const total = num(row.total), back = num(row.returned)
  if (total !== null && back !== null && back > total) warnings.push('Returned quantity is more than total input')
  if (!filled(row.evidence)) warnings.push('Evidence reference is empty')
  if (total !== null && total <= 0) warnings.push('Total input must be above zero')
  if (!filled(row.material)) missing.push('material')
  // A blank returned factor is never read as zero.
  for (const [key, label] of [['total', 'total input'], ['returned', 'returned quantity'], ['virginEf', 'virgin factor'], ['returnedEf', 'returned-material factor']]) if (num(row[key]) === null) missing.push(label)
  const noTransport = !filled(row.tkm) && !filled(row.transportEf)
  if (!noTransport && (num(row.tkm) === null || num(row.transportEf) === null)) missing.push('transport inputs')
  const tkm = noTransport ? 0 : row.tkm, tef = noTransport ? 0 : row.transportEf
  const counts = !remelt && !warnings.length && !missing.length
  const base = { warnings, missing, remelt, counts }
  if (!counts) {
    const empty = (label, unit) => ({ label, unit, value: null, formula: '', substitution: '' })
    return { ...base, virgin: empty('Virgin material', 't'), emissions: empty('Emissions with returned material', 'tCO2e'), allVirgin: empty('Emissions if all virgin', 'tCO2e'), avoided: empty('Carbon avoided', 'tCO2e'), content: empty('Recycled content', '%'),
      note: remelt ? 'Shown only. Credited at the receiving plant, so this plant’s input is not reduced.' : warnings.length ? 'Not counted: fix the warning.' : `${VERIFY} ${missing.join(', ')}` }
  }
  const virgin = calc('Virgin material', '{total} − {returned}', { total: [row.total, 't'], returned: [row.returned, 't'] }, (v) => v.total - v.returned, 't', 2)
  const emissions = calc('Emissions with returned material', '{virgin} × {vEF} + {returned} × {rEF} + {tkm} × {tEF} / 1000',
    { virgin: [virgin.value, 't'], vEF: [row.virginEf, 't/t'], returned: [row.returned, 't'], rEF: [row.returnedEf, 't/t'], tkm: [tkm, 't-km'], tEF: [tef, 'kg/t-km'] },
    (v) => v.virgin * v.vEF + v.returned * v.rEF + (v.tkm * v.tEF) / 1000, 'tCO2e', 2)
  const allVirgin = calc('Emissions if all virgin', '{total} × {vEF}', { total: [row.total, 't'], vEF: [row.virginEf, 't/t'] }, (v) => v.total * v.vEF, 'tCO2e', 2)
  const avoided = calc('Carbon avoided', '{all} − {emissions}', { all: [allVirgin.value, 'tCO2e'], emissions: [emissions.value, 'tCO2e'] }, (v) => v.all - v.emissions, 'tCO2e', 2)
  const content = calc('Recycled content', '{returned} / {total} × 100', { returned: [row.returned, 't'], total: [row.total, 't'] }, (v) => (v.returned / v.total) * 100, '%', 1)
  return { ...base, virgin, emissions, allVirgin, avoided, content, note: '' }
}

export const returnedAll = (rows) => (rows ?? []).map((row) => ({ row, ...returned(row) }))

// What the product engine needs: only rows that count (direct reuse, valid). Share is applied to every batch of that material.
export function engineReturns(rows) {
  return returnedAll(rows).filter((x) => x.counts).map(({ row }) => ({
    material: row.material, from: row.from || 'returns', share: num(row.returned) / num(row.total),
    virginEf: num(row.virginEf), returnedEf: num(row.returnedEf),
    tkm: num(row.tkm) ?? 0, returnedTonnes: num(row.returned), transportEf: num(row.transportEf) ?? 0,
  }))
}

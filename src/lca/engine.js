// Cradle-to-gate product carbon footprint per batch (work order). Pure functions; no I/O.
// Boundary: materials (BOM) + process energy tagged to the batch + a share of facility overhead.
// Shared overhead is allocated by machine-hours, and re-run under mass and economic value so the
// three can be cross-checked (ISO 14044 asks for a sensitivity check on allocation choices).

const KEYS = ['machine_hours', 'mass', 'economic']
const OVERHEAD_ASSETS = new Set(['CMP-05', 'BLR-06', 'CWP-07']) // compressed air, steam, cooling water: facility utilities, not tagged to one batch
const OVERHEAD_PLANT = new Set(['lpg', 'diesel']) // plant fuels; materials and inbound freight come from the BOM, commute is outside the boundary

const sha256 = async (text) => {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function lcaModel({ model, products, bom, workorders }) {
  const factor = Object.fromEntries(model.factors.map((f) => [f.activity_type, f]))
  const prod = Object.fromEntries(products.map((p) => [p.product_id, {
    ...p, unit_mass_kg: Number(p.unit_mass_kg), unit_price_inr: Number(p.unit_price_inr), scrap_rate: Number(p.scrap_rate), covered: p.cbam_covered === 'yes',
  }]))
  const bomByProduct = {}
  for (const b of bom) (bomByProduct[b.product_id] ??= []).push({ ...b, mass_kg_per_unit: Number(b.mass_kg_per_unit), factor: factor[b.factor_id] })
  const orders = workorders.map((w) => ({ ...w, good_units: Number(w.good_units), scrap_units: Number(w.scrap_units), product: prod[w.product_id] }))
    .filter((w) => w.product && w.good_units > 0)
  return { factor, prod, bomByProduct, orders, byMonth: group(orders, (w) => w.month) }
}

const group = (list, key) => list.reduce((map, x) => (map.get(key(x)) ?? map.set(key(x), []).get(key(x))).push(x) && map, new Map())
const emit = (factor, qty) => qty * factor.kgco2e_per_unit
// Data quality: lower is better (1 primary measured … 4 proxy/allocated). Emission-weighted.
const SCORE = { measured: 1, metered: 2, secondary: 3, allocated: 4 }
const RATING = (s) => (s <= 1.5 ? 'A' : s <= 2.3 ? 'B' : s <= 3.2 ? 'C' : 'D')

// `rows` are the approved ledger readings; `lm` is lcaModel output.
export function computeBatch(wo, lm, rows, options = {}) {
  const inMonth = (r) => r.date.startsWith(wo.month)
  const tagged = rows.filter((r) => inMonth(r) && r.job_id === wo.job_id)
  const parts = [] // every emission contribution, with its lineage

  // Materials from the BOM, scaled up for scrap (extra input the batch consumed).
  // A material with a validated returned-material row is split into a virgin part and a returned part.
  const returns = options.returns ?? []
  const withReturns = options.apply !== false
  const same = (x, y) => String(x).trim().toLowerCase() === String(y).trim().toLowerCase()
  const materialMass = 1 + wo.product.scrap_rate
  for (const b of lm.bomByProduct[wo.product_id] ?? []) {
    const qty = b.mass_kg_per_unit * materialMass * wo.good_units
    const ret = returns.find((r) => same(r.material, b.material))
    const base = { stage: 'Materials', scope: b.factor.scope, quality: 'secondary', at: b.stage, unit: b.factor.unit, factor_id: b.factor.activity_type }
    if (!ret) {
      parts.push({ ...base, label: `${b.material}`, quantity: qty, kgco2e: emit(b.factor, qty), basis: `${qty.toFixed(0)} ${b.factor.unit} × ${b.factor.kgco2e_per_unit} (${b.factor.activity_type} ${b.factor.version})`, factor_version: b.factor.version })
      continue
    }
    // Returned material is not zero carbon: it is taken off the virgin input and added back with its own factor.
    const back = withReturns ? qty * ret.share : 0
    const virgin = qty - back
    parts.push({ ...base, label: `${b.material} (virgin)`, quantity: virgin, kgco2e: virgin * ret.virginEf, basis: `${virgin.toFixed(0)} ${b.factor.unit} × ${ret.virginEf} (entered)`, factor_version: 'entered' })
    if (back > 0) {
      parts.push({ ...base, label: `${b.material} (returned from ${ret.from})`, quantity: back, kgco2e: back * ret.returnedEf, returned: true, basis: `${back.toFixed(0)} ${b.factor.unit} × ${ret.returnedEf} (entered)`, factor_version: 'entered' })
      const tkm = ret.returnedTonnes ? (ret.tkm * (back / 1000)) / ret.returnedTonnes : 0
      if (tkm > 0) parts.push({ ...base, label: 'Return transport', factor_id: 'return_transport', quantity: tkm, unit: 't-km', returned: true, kgco2e: tkm * ret.transportEf, basis: `${tkm.toFixed(0)} t-km × ${ret.transportEf} (entered)`, factor_version: 'entered' })
    }
  }
  // Process energy tagged to this batch (primary telemetry).
  for (const r of tagged) {
    const f = lm.factor[r.activity_type]
    parts.push({ stage: 'Process energy', label: lm.factor[r.activity_type].label, scope: f.scope, at: r.asset_id, quantity: r.quantity, unit: r.unit,
      quality: r.source === 'iot' ? 'measured' : 'metered', kgco2e: emit(f, r.quantity),
      basis: `${r.quantity} ${r.unit} on ${r.date} shift ${r.shift}`, factor_id: f.activity_type, factor_version: f.version,
      ref: r.ref, machine_hours: r.run_hours ?? 0 })
  }

  // Facility overhead for the month, shared across that month's batches.
  const siblings = lm.byMonth.get(wo.month) ?? [wo]
  const weight = (w, key) => {
    if (key === 'mass') return w.good_units * w.product.unit_mass_kg
    if (key === 'economic') return w.good_units * w.product.unit_price_inr
    return rows.filter((r) => r.date.startsWith(w.month) && r.job_id === w.job_id).reduce((a, r) => a + (r.run_hours ?? 0), 0) || w.good_units
  }
  const overheadPool = rows.filter(inMonth).filter((r) => OVERHEAD_ASSETS.has(r.asset_id) || OVERHEAD_PLANT.has(r.activity_type))
  const poolScope = { 1: 0, 2: 0 }
  for (const r of overheadPool) poolScope[lm.factor[r.activity_type].scope] += emit(lm.factor[r.activity_type], r.quantity)
  const poolTotal = poolScope[1] + poolScope[2]

  const shareUnder = (key) => {
    const total = siblings.reduce((a, w) => a + weight(w, key), 0)
    return total ? weight(wo, key) / total : 1 / siblings.length
  }
  // Overhead is shared by machine-hours unless the caller picks another key (the XYZ sample uses output mass).
  const allocation = options.allocation ?? 'machine_hours'
  // Economic value is only cross-checked when every product has a price.
  const keys = KEYS.filter((k) => k !== 'economic' || Number.isFinite(wo.product.unit_price_inr))
  const share = shareUnder(allocation)
  const overheadScopes = { 1: poolScope[1] * share, 2: poolScope[2] * share }
  parts.push({ stage: 'Facility overhead', label: `Compressed air, steam, cooling water and plant fuels (allocated by ${allocation.replace('_', '-')})`, scope: 2,
    quality: 'allocated', kgco2e: poolTotal * share, scope1: overheadScopes[1], scope2: overheadScopes[2],
    basis: `${poolTotal.toFixed(0)} kgCO₂e pool × ${(share * 100).toFixed(1)}% share`, allocated: true })

  const total = parts.reduce((a, p) => a + p.kgco2e, 0)
  const scope1 = parts.reduce((a, p) => a + (p.scope1 ?? (p.scope === 1 ? p.kgco2e : 0)), 0)
  const scope2 = parts.reduce((a, p) => a + (p.scope2 ?? (p.scope === 2 ? p.kgco2e : 0)), 0)
  const perUnit = total / wo.good_units

  // Allocation sensitivity: overhead share per unit under each key; spread drives confidence.
  const perUnitUnder = Object.fromEntries(keys.map((k) => [k, (total - poolTotal * share + poolTotal * shareUnder(k)) / wo.good_units]))
  const spread = Math.max(...Object.values(perUnitUnder)) - Math.min(...Object.values(perUnitUnder))
  const spreadPct = perUnit ? (spread / perUnit) * 100 : 0

  // CBAM embedded emissions (covered steel goods): Annex II -> direct emissions only; electricity (indirect) excluded; precursor steel added.
  const precursor = parts.filter((p) => p.factor_id === 'steel').reduce((a, p) => a + p.kgco2e, 0)
  const cbamPerUnit = wo.product.covered ? (scope1 + precursor) / wo.good_units : null

  const dqrScore = total ? parts.reduce((a, p) => a + SCORE[p.quality] * p.kgco2e, 0) / total : 4
  const lineage = {
    wo_id: wo.wo_id, product: wo.product.name, cn_code: wo.product.cn_code, month: wo.month, good_units: wo.good_units,
    scrap_units: wo.scrap_units, allocation, boundary: 'cradle-to-gate',
    factors: [...new Set(parts.filter((p) => p.factor_version).map((p) => `${p.factor_id}@${p.factor_version}`))].sort(),
    reading_refs: tagged.map((r) => r.ref).filter(Boolean).sort(),
  }
  // The month's overhead pool by source, and this batch's share of it under each allocation key.
  const pool = {}
  for (const r of overheadPool) {
    const key = r.asset_id === 'PLANT' ? r.activity_type : r.asset_id
    const p = (pool[key] ??= { quantity: 0, unit: r.unit, kgco2e: 0 })
    p.quantity += r.quantity
    p.kgco2e += emit(lm.factor[r.activity_type], r.quantity)
  }
  const shares = Object.fromEntries(keys.map((k) => [k, shareUnder(k)]))

  return {
    wo, parts, total, perUnit, scope1, scope2, perUnitUnder, allocation, spreadPct, pool, shares, poolTotal, poolScope,
    cbamPerUnit, covered: wo.product.covered, dqrScore, rating: RATING(dqrScore), lineage,
  }
}

export const fingerprint = (lineage) => sha256(JSON.stringify(lineage))

// Audit CSV: one row per emission contribution, plus a batch summary line. Reproducible from the ledger.
export function auditCsv(result) {
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v))
  const header = ['wo_id', 'product', 'cn_code', 'stage', 'input', 'scope', 'data_quality', 'kgco2e', 'basis', 'factor']
  const rows = result.parts.map((p) => [result.wo.wo_id, result.wo.product.name, result.wo.product.cn_code, p.stage, p.label,
    p.scope, p.quality, p.kgco2e.toFixed(2), p.basis, p.factor_version ? `${p.factor_id}@${p.factor_version}` : 'n/a'])
  const summary = ['SUMMARY', `per unit ${result.perUnit.toFixed(3)} kgCO2e`, `total ${result.total.toFixed(1)} kgCO2e`,
    `good ${result.wo.good_units}`, `DQR ${result.rating}`, `alloc spread ${result.spreadPct.toFixed(0)}%`,
    result.covered ? `CBAM ${result.cbamPerUnit.toFixed(3)} kgCO2e/unit` : 'not in CBAM scope', '', '', '']
  return [header, ...rows, summary].map((r) => r.map(esc).join(',')).join('\n') + '\n'
}

// ---- Material process flow: the same batch laid out stage by stage ----
export const LINE_NAMES = { 'PKL-01': 'Pickling', 'CRM-02': 'Cold rolling', 'FUR-03': 'Galvanizing (CGL)', 'CCL-04': 'Colour coating (CCL)' }
const total = (list, pick) => list.reduce((a, x) => a + pick(x), 0)

// `edits` is { [stageId]: { input, output, scrap, kwh, gas, water } }: what-if values typed over the ledger figures.
// With nothing edited the chain total equals the batch total, because both come from the same parts.
export function buildChain(result, lm, { edits = {}, autoChain = true, boundary = 'cradle' } = {}) {
  const { wo, parts } = result
  const route = (wo.product.route || '').split('|').filter(Boolean)
  // Tonnes come from units × the product's own unit mass, so there is one source for mass.
  const good = (wo.good_units * wo.product.unit_mass_kg) / 1000
  const loss = (good * wo.product.scrap_rate) / Math.max(route.length, 1)
  const waterParts = parts.filter((p) => p.factor_id === 'water')
  const water = total(waterParts, (p) => p.quantity)
  const ids = ['intake', ...route, 'dispatch']
  const stages = []
  let previous = null
  ids.forEach((id, i) => {
    const line = route.indexOf(id)
    const e = edits[id] ?? {}
    const pick = (key, base) => (e[key] === undefined || e[key] === '' || !(Number(e[key]) >= 0) ? base : Number(e[key]))
    const energy = (type) => total(parts.filter((p) => p.stage === 'Process energy' && p.at === id && p.factor_id === type), (p) => p.quantity)
    const baseKwh = energy('electricity')
    const baseGas = energy('rlng')
    const baseWater = line >= 0 ? water / route.length : 0
    const baseScrap = line >= 0 ? loss : 0
    const planned = line >= 0 ? good + loss * (route.length - line) : id === 'intake' ? good + loss * route.length : good
    const chained = autoChain && previous
    const input = chained ? previous.output : pick('input', planned)
    const scrap = pick('scrap', baseScrap)
    const output = id === 'intake' ? pick('output', input) : pick('output', Math.max(0, input - scrap))
    stages.push({ id, index: i, name: id === 'intake' ? 'Intake: raw material and logistics' : id === 'dispatch' ? 'QA and dispatch' : LINE_NAMES[id] ?? id,
      input, output, scrap, chained: Boolean(chained), kwh: pick('kwh', baseKwh), gas: pick('gas', baseGas), water: pick('water', baseWater), base: { kwh: baseKwh, gas: baseGas, water: baseWater, input: planned } })
    previous = stages.at(-1)
  })

  const first = stages[1] ?? stages[0]
  // Coil and freight follow the tonnage entering the first line.
  const scale = first.base.input ? first.input / first.base.input : 1
  const overhead = result.poolTotal * result.shares[result.allocation]
  const overheadList = Object.entries(result.pool).map(([name, p]) => ({ name, kgco2e: p.kgco2e * result.shares[result.allocation] }))
  for (const s of stages) {
    const materials = total(parts.filter((p) => p.stage === 'Materials' && p.factor_id !== 'water' && p.at === s.id), (p) => p.kgco2e) * (s.id === 'intake' ? scale : 1)
      + s.water * (lm.factor.water?.kgco2e_per_unit ?? 0)
    const process = s.kwh * lm.factor.electricity.kgco2e_per_unit + s.gas * lm.factor.rlng.kgco2e_per_unit
    s.materials = boundary === 'cradle' ? materials : 0
    s.process = process
    s.kgco2e = s.materials + s.process // facility overhead is shown on its own line, not inside a stage
    s.unaccounted = s.input - s.output - (s.id === 'intake' ? 0 : s.scrap)
    s.breaks = s.index > 0 ? s.input - stages[s.index - 1].output : 0
  }
  const sum = (key) => total(stages, (s) => s[key])
  const finished = stages.at(-1).output
  const stageTotal = sum('kgco2e')
  const kg = stageTotal + overhead
  const units = (finished * 1000) / wo.product.unit_mass_kg
  const per = (value) => (units ? value / units : null)
  const scope1 = total(stages, (s) => s.gas * lm.factor.rlng.kgco2e_per_unit) + result.poolScope[1] * result.shares[result.allocation]
  const precursor = total(parts.filter((p) => p.factor_id === 'steel'), (p) => p.kgco2e) * scale
  const unaccounted = total(stages, (s) => Math.abs(s.unaccounted) + Math.abs(s.breaks))
  return {
    stages, boundary, total: kg, stageTotal, materials: sum('materials'), process: sum('process'), overhead, overheadList,
    finished, perUnit: per(kg), scrap: sum('scrap'), rawIn: first.input,
    transfer: total(stages.slice(1, -2), (s) => s.output),
    cbamPerUnit: result.covered ? per(scope1 + precursor) : null,
    perUnitUnder: Object.fromEntries(Object.entries(result.shares).map(([k, share]) => [k, per(kg - overhead + result.poolTotal * share)])),
    unaccounted, balanced: unaccounted < 0.5,
  }
}

// Improvement options for the batch. Percentages, prices and investments are default assumptions to verify.
export const RATES = { electricity: 8.2, rlng: 45.63, coilLoss: 25000 } // Rs per kWh, per SCM, net Rs lost per tonne scrapped
export function fixes(result, chain, lm, annualUnits) {
  const factor = (id) => lm.factor[id].kgco2e_per_unit
  const lines = chain.stages.filter((s) => s.id !== 'intake' && s.id !== 'dispatch')
  const poolShare = (key) => (result.pool[key]?.quantity ?? 0) * result.shares[result.allocation]
  const list = []
  const add = (id, title, finding, percent, quantity, unit, kg, rate, investment) => {
    if (!(quantity > 0) || !chain.finished) return
    const units = (chain.finished * 1000) / result.wo.product.unit_mass_kg
    const perUnit = kg / units
    const lakh = (quantity / units) * annualUnits * rate / 1e5
    list.push({ id, title, finding, perUnit, lakh, investment, payback: lakh > 0 ? (investment / lakh) * 12 : null,
      formula: `${percent} % assumption: ${quantity.toFixed(1)} ${unit} saved in the batch; kgCO₂e per unit = ${kg.toFixed(0)} / ${units.toFixed(0)}; Rs lakh/yr = ${(quantity / units).toFixed(4)} ${unit} per unit × ${annualUnits.toFixed(0)} units × Rs ${rate} / 1,00,000` })
  }
  const worst = [...lines].sort((a, b) => b.scrap - a.scrap)[0]
  if (worst && chain.boundary === 'cradle') {
    const t = worst.scrap * 0.25
    add('scrap', `Cut scrap at ${worst.name} by 25 %`, `${worst.scrap.toFixed(0)} t scrapped in the batch`, 25, t, 't', t * 1000 * factor('steel'), RATES.coilLoss, 45)
  }
  const gas = lines.reduce((a, s) => a + s.gas, 0)
  add('heat', 'Waste heat recovery on furnace and curing ovens', `${gas.toFixed(0)} SCM of gas used by line furnaces`, 8, gas * 0.08, 'SCM', gas * 0.08 * factor('rlng'), RATES.rlng, 38)
  const air = poolShare('CMP-05')
  add('air', 'Repair compressed air leaks and lower pressure', `${air.toFixed(0)} kWh of compressor power allocated`, 15, air * 0.15, 'kWh', air * 0.15 * factor('electricity'), RATES.electricity, 4.5)
  const pumps = poolShare('CWP-07')
  add('pumps', 'Variable speed drives on cooling water pumps', `${pumps.toFixed(0)} kWh of pumping power allocated`, 20, pumps * 0.2, 'kWh', pumps * 0.2 * factor('electricity'), RATES.electricity, 12)
  const power = lines.reduce((a, s) => a + s.kwh, 0)
  add('drives', 'Drive tuning and idle-running control on lines', `${power.toFixed(0)} kWh used by line drives`, 5, power * 0.05, 'kWh', power * 0.05 * factor('electricity'), RATES.electricity, 9)
  return list
}

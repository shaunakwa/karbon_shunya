import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FILES, buildModel } from '../data/model.js'
import { csvObjects } from '../data/parse.js'
import { buildChain, computeBatch, lcaModel } from './engine.js'
import { engineReturns, returned, returnedAll, secondLife } from './circularity.js'

const read = (f) => readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8')
const model = buildModel(FILES.map((f) => read(`${f}.csv`)))
const lca = lcaModel({ model, products: csvObjects(read('products.csv')), bom: csvObjects(read('bom.csv')), workorders: csvObjects(read('workorders.csv')) })
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`)

const motor = { name: 'M', rated: '7.5', load: '80', hours: '1000', oldEff: '86', newEff: '90', embodied: '300', condition: 'Good', status: 'Being replaced', refrigerant: 'No', resale: '' }

test('T1 reuse pays off at low running hours', () => {
  const r = secondLife(motor, '2024-25')
  near(r.extraKwh.value, 310, 1); near(r.extraCo2.value * 1000, 220, 1); near(r.breakEven.value, 1363, 1)
  assert.match(r.recommendation, /^Reuse/)
  assert.match(r.rule, /Rule 3/)
})
test('T2 same machine at 8,000 hours', () => {
  assert.equal(secondLife({ ...motor, hours: '8000', resale: '15000' }, '2024-25').recommendation, 'Resell')
  assert.equal(secondLife({ ...motor, hours: '8000' }, '2024-25').recommendation, 'Refurbish or recycle, review with maintenance')
  assert.equal(secondLife({ ...motor, hours: '8000', refrigerant: 'Yes' }, '2024-25').recommendation, 'Recycle, recover refrigerant')
})
test('T3 poor condition is recycled; missing data is flagged', () => {
  assert.equal(secondLife({ ...motor, condition: 'Poor' }, '2024-25').recommendation, 'Recycle')
  assert.equal(secondLife({ ...motor, condition: 'Poor', refrigerant: 'Yes' }, '2024-25').recommendation, 'Recycle, recover refrigerant first')
  const blank = secondLife({ ...motor, embodied: '' }, '2024-25')
  assert.equal(blank.breakEven.value, null); assert.equal(blank.recommendation, '')
})

const ret = { material: 'Hot-rolled coil', total: '1000', returned: '150', from: 'Customer', use: 'Reused directly at this plant', virginEf: '2.0', returnedEf: '0.5', tkm: '', transportEf: '', evidence: 'WB-001' }
test('T4 returned material arithmetic', () => {
  const r = returned(ret)
  assert.equal(r.virgin.value, 850); assert.equal(r.emissions.value, 1775); assert.equal(r.allVirgin.value, 2000); assert.equal(r.avoided.value, 225); assert.equal(r.content.value, 15)
})
test('T5 returned above input, or no evidence, is not counted', () => {
  const over = returned({ ...ret, returned: '1200' })
  assert.equal(over.counts, false); assert.ok(over.warnings.length); assert.equal(over.avoided.value, null)
  assert.equal(returned({ ...ret, evidence: '' }).counts, false)
  assert.equal(returned({ ...ret, returnedEf: '' }).counts, false) // blank factor is never zero
})
test('T6 remelting elsewhere is shown but does not reduce input', () => {
  const r = returned({ ...ret, use: 'Sent to another plant for remelting' })
  assert.equal(r.counts, false); assert.match(r.note, /receiving plant/)
  assert.equal(engineReturns([{ ...ret, use: 'Sent to another plant for remelting' }]).length, 0)
  assert.equal(returnedAll([ret, { ...ret, returned: '2000' }]).filter((x) => x.counts).length, 1)
})

test('returned material splits the engine result into virgin and returned', () => {
  const wo = lca.orders.find((w) => w.product_id === 'P-PPGI')
  const plain = computeBatch(wo, lca, model.readings)
  const returns = engineReturns([ret])
  const withR = computeBatch(wo, lca, model.readings, { returns })
  const without = computeBatch(wo, lca, model.readings, { returns, apply: false })
  assert.ok(withR.parts.some((p) => p.returned)); assert.ok(withR.total < without.total)
  near(without.total - withR.total, without.parts.filter((p) => p.label.startsWith('Hot-rolled coil'))[0].kgco2e * 0.15 * (1 - 0.5 / 2), 1)
  assert.equal(plain.parts.some((p) => p.returned), false)
})

test('T7 CBAM scope: a product that is not covered shows out of scope', () => {
  const wo = lca.orders[0]
  const out = computeBatch({ ...wo, product: { ...wo.product, covered: false, cn_code: '8481 80' } }, lca, model.readings)
  assert.equal(out.covered, false); assert.equal(out.cbamPerUnit, null)
})

test('T8 stages + facility overhead = batch total; input = good + scrap, for every batch', () => {
  for (const wo of lca.orders) {
    const result = computeBatch(wo, lca, model.readings)
    const chain = buildChain(result, lca, {})
    near(chain.stageTotal + chain.overhead, chain.total, 0.001)
    near(chain.total, result.total, 1)
    near(chain.rawIn, chain.finished + chain.scrap, 0.01)
    assert.equal(chain.balanced, true, wo.wo_id)
  }
})

test('one source for unit mass: tonnes follow the product unit mass', () => {
  const wo = lca.orders[0]
  const light = { ...wo, product: { ...wo.product, unit_mass_kg: 1.9 } }
  const chain = buildChain(computeBatch(light, lca, model.readings), lca, {})
  near(chain.finished, (wo.good_units * 1.9) / 1000, 0.001)
  near(chain.perUnit, chain.total / wo.good_units, 0.001)
})

test('an edited chain that does not balance is reported', () => {
  const wo = lca.orders[0]
  const chain = buildChain(computeBatch(wo, lca, model.readings), lca, { autoChain: false, edits: { 'PKL-01': { output: '1' } } })
  assert.equal(chain.balanced, false)
})

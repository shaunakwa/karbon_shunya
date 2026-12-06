import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compute } from './calc.js'
import { SAMPLE_JSW, DUMMY_VALUES } from './sample_jsw.js'
import { secondLifeAll, returnedAll, engineReturns } from '../lca/circularity.js'
import { jswData } from '../lca/jsw.js'
import { buildChain, computeBatch } from '../lca/engine.js'

const r = compute(SAMPLE_JSW)
const within = (got, want, pct = 0.5) => assert.ok(Math.abs(got - want) <= Math.abs(want) * (pct / 100), `${got} is not within ${pct}% of ${want}`)

test('JSW sample: audit results match the report', () => {
  within(r.mkcal.value, 180557); within(r.toe.value, 18056); within(r.scope1.value, 27926); within(r.scope2.value, 50963); within(r.emissions.value, 78889)
  within(r.sec.toe.value, 0.0569); within(r.sec.intensity.value, 0.2487); within(r.utilisation.value, 52.9); within(r.cost.value, 10473.65)
  const top = [...r.machines].sort((a, b) => b.share.value - a.share.value)[0]
  assert.equal(top.name, 'CGL line incl. furnace'); within(top.share.value, 47.6)
  within(r.oven.efficiency.value, 76.41); within(r.power.needed.value, 39.4)
  assert.deepEqual(r.pm.readings.filter((x) => x.flag).map((x) => `${x.time} ${x.flag}`), ['14:40 Below LL', '15:30 Above UL'])
  within(r.encon.savings.value, 316.01); within(r.encon.investment.value, 249.2); within(r.encon.payback.value, 9.46); within(r.encon.co2.value, 2405)
})

test('JSW sample: only the baseline SEC is awaiting data, and DUMMY values are listed', () => {
  assert.deepEqual(r.missing, ['SEC change against baseline'])
  assert.ok(DUMMY_VALUES.some(([, , mark]) => mark === 'DUMMY') && DUMMY_VALUES.some(([, , mark]) => mark === 'ASSUMPTION'))
  assert.equal(SAMPLE_JSW.approval, null)
})

test('JSW sample: circularity results', () => {
  const by = Object.fromEntries(secondLifeAll(SAMPLE_JSW.secondLife, SAMPLE_JSW.meta.fy).list.map((x) => [x.row.name, x]))
  within(by['Pickling rinse tank-1 motor'].outputKw.value, 5.93, 0.2); within(by['Pickling rinse tank-1 motor'].breakEven.value, 1900, 1)
  assert.match(by['Pickling rinse tank-1 motor'].recommendation, /^Reuse/)
  assert.equal(by['Pickling rinse tank-5 motor'].recommendation, 'Recycle')
  assert.equal(by['Acid tank-2 motor'].recommendation, 'Resell')
  assert.equal(by['Acid tank-3 motor'].recommendation, 'Refurbish or recycle, review with maintenance')
  assert.equal(by['Split AC units (30 nos, 1.5 TR)'].recommendation, 'Recycle, recover refrigerant')
  const [coil, offcuts] = returnedAll(SAMPLE_JSW.returns)
  within(coil.virgin.value, 502516); within(coil.emissions.value, 1157136.8, 0.001); within(coil.allVirgin.value, 1167286.8, 0.001); within(coil.avoided.value, 10150, 0.001); within(coil.content.value, 0.99, 1)
  assert.equal(offcuts.counts, false); assert.match(offcuts.note, /receiving plant/)
})

test('JSW LCA: mass balances, stages + overhead = total, returns lower every product', () => {
  const { lca, rows } = jswData()
  const returns = engineReturns(SAMPLE_JSW.returns)
  assert.equal(lca.orders.length, 48)
  const hr = Object.values(lca.prod).reduce((a, p) => a + lca.orders.filter((w) => w.product_id === p.product_id).reduce((b, w) => b + w.good_units * (1 + p.scrap_rate), 0), 0)
  within(hr, 507516, 0.01)
  for (const wo of lca.orders) {
    const result = computeBatch(wo, lca, rows, { allocation: 'mass', returns })
    const chain = buildChain(result, lca, {})
    assert.ok(Math.abs(chain.total - result.total) < 1, wo.wo_id); assert.ok(chain.balanced, wo.wo_id); assert.equal(result.covered, true)
  }
  const sum = (id, o) => lca.orders.filter((w) => w.product_id === id).reduce((a, w) => a + computeBatch(w, lca, rows, o).total, 0)
  let drop = 0
  for (const id of Object.keys(lca.prod)) {
    const without = sum(id, { allocation: 'mass', returns, apply: false }), withR = sum(id, { allocation: 'mass', returns })
    assert.ok(withR < without, id); drop += without - withR
  }
  within(drop / 1000, 10150, 0.1)
})

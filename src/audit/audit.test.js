import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compute, encon, fmt, loadingRemark } from './calc.js'
import { conclusion, keyFindings, splitLine } from './findings.js'
import { BLANK, SAMPLE } from './sample.js'

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const r = compute(SAMPLE)

test('energy, TOE and Scope 2 match hand calculations', () => {
  const grid = r.sources[0]
  const kwh = SAMPLE.monthly.reduce((a, m) => a + m.kwh, 0)
  near(grid.mkcal.value, (kwh * 860) / 1e6)
  near(grid.toe.value, grid.mkcal.value / 10)
  near(grid.co2.value, (kwh * 0.675) / 1000)
  near(r.emissions.value, r.scope1.value + r.scope2.value)
  near(r.months.rows[0].gasMkcal.value, (SAMPLE.monthly[0].gas * 10000) / 1e6)
  near(compute({ ...SAMPLE, meta: { ...SAMPLE.meta, fy: '2024-25' } }).sources[0].co2.value, (kwh * 0.71) / 1000)
  assert.deepEqual(r.missing, [])
})

test('motor loading bands', () => {
  assert.deepEqual([69.9, 70, 85, 85.1].map(loadingRemark), ['Under Loading', 'Sufficient Loading', 'Sufficient Loading', 'Optimal or High Loading'])
  near(r.motors[0].loading.value, (46 / 75) * 100)
})

test('motor loading: BEE method divides by efficiency first', () => {
  const m = compute({ ...SAMPLE, motors: [{ name: 'T', rated: '7.5', active: '5.96', efficiency: '88' }] }).motors[0]
  near(m.loading.value, 79.4667, 1e-3)
  near(m.bee.value, 69.9, 0.05)
  assert.equal(m.band, 'Under Loading')
  assert.equal(m.remark, 'Under Loading')
  const noEff = compute({ ...SAMPLE, motors: [{ name: 'T', rated: '7.5', active: '5.96', efficiency: '' }] }).motors[0]
  assert.equal(noEff.bee, null)
  assert.match(noEff.remark, /efficiency not given/)
})

test('key findings and conclusion use the same numbers as the dashboard', () => {
  const list = keyFindings(SAMPLE, r)
  assert.ok(list.length >= 6 && list.length <= 10, String(list.length))
  const text = list.join(' ')
  for (const v of [fmt(r.toe.value, 0), fmt(r.mkcal.value, 0), fmt(r.emissions.value, 0), fmt(r.scope1.value, 0), fmt(r.scope2.value, 0), fmt(r.sec.toe.value, 4), fmt(r.encon.savings.value, 1)]) assert.ok(text.includes(v), `${v} not in findings`)
  assert.ok(text.includes(splitLine(r.energySplit)))
  const words = conclusion(SAMPLE, r).join(' ').split(/\s+/).length
  assert.ok(words >= 150 && words <= 250, `conclusion has ${words} words`)
})

test('Scope 3 is split for display and never added to Scope 1 + 2', () => {
  near(Object.values(r.scope3Split).reduce((a, b) => a + b, 0), r.scope3.value)
  near(r.emissions.value, r.scope1.value + r.scope2.value)
  assert.ok(r.scope3Rows.every((x) => x.estimate), 'sample factors are defaults, so every row is an estimate')
  assert.deepEqual(Object.keys(r.scope3Split).sort(), ['Inbound freight', 'Other', 'Purchased materials'])
})

test('a month below 10 % of the line average is flagged as a likely typing mistake', () => {
  assert.deepEqual(r.months.warnings, [])
  const monthly = SAMPLE.monthly.map((m, i) => (i === 3 ? { ...m, l1: '12' } : m))
  const w = compute({ ...SAMPLE, monthly }).months.warnings
  assert.equal(w.length, 1)
  assert.equal(w[0].month, SAMPLE.monthly[3].month)
  assert.match(w[0].text, /below 10 %/)
})

test('power factor, savings and payback', () => {
  near(r.power.needed.value, 1800 * (Math.tan(Math.acos(0.88)) - Math.tan(Math.acos(0.99))))
  near(r.power.kva.value ** 2, 1800 ** 2 + r.power.kvar.value ** 2, 1e-3)
  const m = encon({ elecKwh: '100000', thermalQty: '', investment: '4' }, SAMPLE)
  near(m.savings.value, 8.2)
  near(m.payback.value, (4 / 8.2) * 12)
  near(m.co2.value, 67.5)
  assert.equal(encon({ elecKwh: '', thermalQty: '', investment: '4' }, SAMPLE).payback.value, null)
})

test('oven losses and efficiency reconcile; limits are flagged', () => {
  near(r.oven.efficiency.value + r.oven.lossTotal.value, 100)
  assert.ok(r.oven.efficiency.value > 30 && r.oven.efficiency.value < 80, String(r.oven.efficiency.value))
  assert.deepEqual(r.pm.breaches.map((b) => b.flag), ['Above UL', 'Below LL'])
})

test('missing data stays missing, never zero', () => {
  const empty = compute(BLANK)
  assert.equal(empty.mkcal.value, null)
  assert.equal(empty.emissions.value, null)
  assert.ok(empty.missing.length > 0)
  const partial = compute({ ...SAMPLE, monthly: SAMPLE.monthly.map((m, i) => (i ? m : { ...m, kwh: '' })) })
  assert.equal(partial.scope2.value, null)
})

test('server: login, role rules and stale saves', async () => {
  Object.assign(process.env, { MANAGER_PASSWORD: 'm-test', AUDITOR_PASSWORD: 'a-test', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '' })
  const { start } = await import('../../server/index.mjs')
  const { server, url, db } = await start({ port: 0, database: ':memory:' })
  const call = async (path, { cookie, body, method = body ? 'POST' : 'GET' } = {}) => {
    const res = await fetch(`${url}api/${path}`, { method, headers: { ...(cookie && { cookie }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) })
    return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] }
  }
  try {
    assert.equal((await call('audit')).status, 401)
    assert.equal((await call('login', { body: { username: 'auditor', password: 'wrong' } })).status, 401)
    assert.equal((await call('login', { body: { username: '__proto__', password: 'x' } })).status, 401)
    const manager = (await call('login', { body: { username: 'manager', password: 'm-test' } })).cookie
    const auditor = (await call('login', { body: { username: 'auditor', password: 'a-test' } })).cookie
    assert.equal((await call('approve', { cookie: manager, body: { name: 'x' } })).status, 403)
    assert.equal((await call('ai', { cookie: manager, body: {} })).status, 403)
    assert.equal((await call('approve', { cookie: manager, body: { name: 'A. Auditor', aea: 'AEA-0001' } })).status, 403)
    assert.equal((await call('approve', { cookie: auditor, body: { name: 'A. Auditor' } })).status, 400) // no accreditation number
    assert.equal((await call('approve', { cookie: auditor, body: { name: 'A. Auditor', aea: '  ' } })).status, 400)
    const signed = (await call('approve', { cookie: auditor, body: { name: 'A. Auditor', aea: 'AEA-0001', designation: 'Accredited Energy Auditor' } })).data
    assert.equal(signed.audit.approval.by, 'A. Auditor')
    assert.equal(signed.audit.approval.aea, 'AEA-0001')
    assert.equal(signed.audit.approval.designation, 'Accredited Energy Auditor')
    assert.ok(!Number.isNaN(Date.parse(signed.audit.approval.at)))
    const edit = structuredClone(signed.audit)
    edit.encon.push({ title: 'New', status: 'accepted' })
    const saved = (await call('audit', { cookie: manager, method: 'PUT', body: { version: signed.version, audit: edit } })).data
    assert.equal(saved.audit.encon.at(-1).status, 'draft')
    assert.equal(saved.audit.encon[0].status, 'accepted')
    assert.equal(saved.audit.approval, null)
    assert.equal((await call('audit', { cookie: manager, method: 'PUT', body: { version: signed.version, audit: edit } })).status, 409)
    assert.equal((await call('ai', { cookie: auditor, body: {} })).status, 400) // no key configured
  } finally {
    server.close()
    db.close()
  }
})

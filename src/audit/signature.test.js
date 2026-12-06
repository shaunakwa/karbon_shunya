import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SignatureBlock, { E_SIGN_NOTE, istStamp } from './SignatureBlock.js'
import { SAMPLE } from './sample.js'
import { SAMPLE_JSW } from './sample_jsw.js'
import { applyEdit } from './rules.js'

const approval = { by: 'A. Auditor', aea: 'AEA-0001', designation: 'Accredited Energy Auditor', at: '2026-12-06T13:28:00.000Z' }
const form1 = (a) => renderToStaticMarkup(h(SignatureBlock, { approval: a, manager: 'Signature of Energy Manager', first: true }))
const form2 = (a) => renderToStaticMarkup(h(SignatureBlock, { approval: a, manager: 'Countersigned by Energy Manager' }))

test('time is shown in IST with the date as DD-MM-YYYY', () => {
  assert.deepEqual(istStamp('2026-12-06T13:28:00.000Z'), { date: '06-12-2026', time: '18:58 IST' })
  assert.deepEqual(istStamp('2026-12-31T20:00:00.000Z'), { date: '01-01-2027', time: '01:30 IST' }) // crosses midnight in IST
})

test('Form 1 and Form 2 show the signature and date after sign-off', () => {
  for (const html of [form1(approval), form2(approval)]) {
    assert.match(html, /Digitally signed by A\. Auditor \(AEA-0001\), Accredited Energy Auditor/)
    assert.match(html, /06-12-2026, 18:58 IST/)
    assert.ok(html.includes(E_SIGN_NOTE))
  }
  assert.match(form1({ ...approval, designation: '' }), /Digitally signed by A\. Auditor \(AEA-0001\)</) // designation is optional
})

test('the Energy Manager line stays blank with and without sign-off', () => {
  for (const a of [null, approval]) {
    assert.match(form1(a), /Signature of Energy Manager: ______________/)
    assert.match(form2(a), /Countersigned by Energy Manager: ______________/)
  }
})

test('before sign-off both forms keep the blank lines', () => {
  for (const html of [form1(null), form2(null)]) {
    assert.match(html, /Signature of Accredited Energy Auditor: ______________/)
    assert.match(html, /Date: ______________/)
    assert.doesNotMatch(html, /Digitally signed/)
  }
})

test('any edit clears the sign-off, so the forms go blank again', () => {
  const signed = { ...SAMPLE, approval }
  const edited = applyEdit('auditor', signed, { ...signed, meta: { ...signed.meta, client: 'Changed' } })
  assert.equal(edited.approval, null)
  assert.doesNotMatch(form1(edited.approval), /Digitally signed/)
  assert.deepEqual(applyEdit('auditor', signed, signed).approval, approval) // no change keeps it
})

test('samples start unsigned', () => {
  assert.equal(SAMPLE.approval, null)
  assert.equal(SAMPLE_JSW.approval, null)
})

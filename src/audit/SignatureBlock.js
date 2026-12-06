import { createElement as h } from 'react'

// Sign-off date as DD-MM-YYYY and time in IST, e.g. 06-12-2026, 18:58 IST.
export function istStamp(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]))
  return { date: `${p.day}-${p.month}-${p.year}`, time: `${p.hour}:${p.minute} IST` }
}

export const signedText = (a) => `Digitally signed by ${a.by}${a.aea ? ` (${a.aea})` : ''}${a.designation ? `, ${a.designation}` : ''}`
export const E_SIGN_NOTE = 'Approved electronically in Karbon Shunya. This is not a digital signature under the IT Act, 2000.'

// The auditor's signature and date lines, used by Form 1 and Form 2 so the two always match.
// The Energy Manager line is never filled: it stays blank for hand signing on the printed copy.
// `manager` is that line's label; `first` puts it above the auditor line (Form 1) or between the auditor and the date (Form 2).
export default function SignatureBlock({ approval, manager, first = false }) {
  const blank = '______________'
  const stamp = approval ? istStamp(approval.at) : null
  const auditor = approval
    ? h('p', { key: 'a', className: 'signed' }, 'Signature of Accredited Energy Auditor: ', h('b', null, signedText(approval)), h('small', { className: 'e-sign' }, E_SIGN_NOTE))
    : h('p', { key: 'a' }, `Signature of Accredited Energy Auditor: ${blank}`)
  const mgr = h('p', { key: 'm', 'data-testid': 'manager-line' }, `${manager}: ${blank}`)
  const date = h('p', { key: 'd' }, 'Date: ', stamp ? h('b', null, `${stamp.date}, ${stamp.time}`) : blank)
  return h('div', { className: 'sign' }, ...(first ? [mgr, auditor, date] : [auditor, mgr, date]))
}

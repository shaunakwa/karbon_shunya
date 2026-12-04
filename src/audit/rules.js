// Role rules for saving the audit, shared by the server and the browser-only demo.
export function applyEdit(role, current, audit) {
  const next = { ...audit }
  if (role !== 'auditor') {
    next.ai = current.ai
    // Only the auditor accepts a measure; an edited measure goes back to draft.
    next.encon = audit.encon.map((m) => (current.encon.some((o) => JSON.stringify(o) === JSON.stringify(m)) ? m : { ...m, status: 'draft' }))
  }
  // Any change to the content withdraws an earlier sign-off.
  const content = (a) => JSON.stringify({ ...a, approval: null })
  next.approval = content(next) === content(current) ? current.approval : null
  return next
}

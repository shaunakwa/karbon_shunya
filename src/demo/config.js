export const SHIFTS = [['A', 'Shift A (06–14)'], ['B', 'Shift B (14–22)'], ['C', 'Shift C (22–06)']]
export const PERIODS = ['This month', 'Latest day', 'Last 7 days', 'Last 3 months', 'Financial year']
export const SCOPE_COLORS = ['#b4472e', '#c0851a', '#2f7f9e']

export const USERS = {
  manager: { name: 'Ramesh Nandkumar', title: 'Energy Manager', short: 'R. Nandkumar', initials: 'EM' },
  auditor: { name: 'Priya Sharma', title: 'Auditor', short: 'P. Sharma', initials: 'AU' },
}

const audit = ['Energy audit', [['manual', 'Manual input'], ['audit', 'Dashboard'], ['report', 'Audit report']]]
const ledger = [['dashboard', 'Ledger overview'], ['input', 'Meter data'], ['machines', 'Machine footprint'], ['analytics', 'Analytics'], ['esg', 'ESG · Scopes'], ['lca', 'Product LCA']]

export const NAV = {
  manager: [audit, ['Carbon ledger', ledger]],
  auditor: [audit, ['Carbon ledger', [...ledger, ['approvals', 'Approvals']]]],
}

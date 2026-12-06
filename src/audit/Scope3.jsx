import { Table } from './parts.jsx'

// Scope 3 is shown on its own and never added to Scope 1 + 2. Every row is tagged as an estimate unless verified.
export default function Scope3Box({ result: r, heading = 'Scope 3 (estimate, value chain)' }) {
  const groups = Object.entries(r.scope3Split)
  return (
    <section className="card stack scope3-box">
      <h2>{heading} <span className="tag-dummy">DUMMY / estimate</span></h2>
      <p className="muted">Shown separately. It is not added to Scope 1 + Scope 2. Quantities come from the audit; factors are standard defaults until the auditor verifies them with site or supplier data.</p>
      {groups.length === 0 ? <p className="muted">No Scope 3 activity data entered.</p> : (
        <>
          <Table head={['Part', 'tCO2e']} rows={[...groups.map(([k, v]) => [k, Number(v.toFixed(1))]), ['Total Scope 3', r.scope3.value === null ? null : Number(r.scope3.value.toFixed(1))]]} />
          <Table head={['Activity', 'Part', 'Quantity', 'Unit', 'Factor (kg CO2e/unit)', 'Factor source', 'tCO2e', 'Status']}
            rows={r.scope3Rows.map((s) => [s.activity || s.category, s.category, s.quantity, s.unit, s.ef, s.source, s.co2.value === null ? null : Number(s.co2.value.toFixed(1)), s.estimate ? 'DUMMY / estimate' : 'Verified'])} />
        </>
      )}
    </section>
  )
}

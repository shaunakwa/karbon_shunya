import { num } from './calc.js'
import { Flag, Table, Value, bars, currentChart, lines, share } from './parts.jsx'
import { ENERGY_NOTE, splitLine } from './findings.js'
import Scope3Box from './Scope3.jsx'
import { SAMPLE_NOTICE } from './sample.js'
import { XYZ_NOTICE } from './sample_xyz.js'

export const energyCharts = (audit, r) => {
  const known = r.sources.filter((s) => s.category !== 'captive')
  const months = r.months.rows
  return {
    share: share(known.map((s) => s.name), known.map((s) => s.toe.value), 'Energy share by source in TOE'),
    toe: bars(known.map((s) => s.name), [['TOE per year', known.map((s) => s.toe.value)]], 'TOE', 'Energy by source'),
    monthly: lines(months.map((m) => m.month), [
      ...audit.meta.lines.map((name, i) => [`${name} (MT)`, months.map((m) => num(m[`l${i + 1}`])), 'MT']),
      ['Electricity (MWh)', months.map((m) => (num(m.kwh) === null ? null : num(m.kwh) / 1000)), 'MWh'],
      ['Gas (SCM)', months.map((m) => num(m.gas)), 'SCM'],
    ], 'Monthly production against electricity and gas'),
    scope2: bars(months.map((m) => m.month), [['Scope 2 (tCO2)', months.map((m) => m.co2.value)]], 'tCO2', 'Monthly Scope 2 emissions'),
    machineShare: share(r.machines.map((m) => m.name), r.machines.map((m) => m.energy.value), 'Machine share of energy'),
    machineBars: bars(r.machines.map((m) => m.name), [
      ['Red: Highest-Consuming Machine', r.machines.map((m) => (m.highest ? m.energy.value : null))],
      ['Green: Other Machines', r.machines.map((m) => (m.highest ? null : m.energy.value))],
    ], 'Million kcal', `Machine energy; highest is ${r.machines.find((m) => m.highest)?.name ?? 'not known'}`, { colors: ['#d62828', '#157a52'], stacked: true }),
    scopes: bars(['Scope 1', 'Scope 2'], [['tCO2e per year', [r.scope1.value, r.scope2.value]]], 'tCO2e', 'Emissions by scope (Scope 1 and 2)'),
    lineSec: bars(r.lineSec.map((l) => l.name), [['Electrical SEC (kWh/MT)', r.lineSec.map((l) => l.electrical?.value ?? null)]], 'kWh/MT', 'Electrical SEC by line'),
  }
}

export default function AuditDashboard({ audit, result: r }) {
  const c = energyCharts(audit, r)
  const stat = (label, x, dp = 1, line, help) => <div className="card stat" key={label}><p className="muted">{label}</p><p className="value">{x.value === null ? <Flag /> : <><Value v={x.value} dp={dp} /> <small>{x.unit}</small></>}</p>{line && <p className="muted">{line}</p>}{help && <p className="muted small">{help}</p>}</div>
  const fy = audit.meta.fy
  const split = splitLine(r.energySplit)
  const card = (title, chart) => <section className="card"><h2>{title}</h2>{chart}</section>
  return (
    <>
      {audit.meta.sample && <p className="sample-mark">{SAMPLE_NOTICE}</p>}
      {audit.meta.xyz && <p className="sample-mark">{XYZ_NOTICE}</p>}
      {r.missing.length > 0 && <p className="note"><b>{r.missing.length} calculations are waiting for data.</b> <a className="link" href="#/manual">Complete the inputs</a></p>}
      <div className="stats">
        {stat(`Total energy consumed (grid electricity + fuels burnt), FY ${fy}`, r.mkcal, 0, split, ENERGY_NOTE)}{stat(`Total energy consumed in TOE (grid electricity + fuels burnt), FY ${fy}`, r.toe, 0, split, ENERGY_NOTE)}{stat('Scope 1', r.scope1, 0)}{stat('Scope 2', r.scope2, 0)}
        {stat('Scope 1 + Scope 2', r.emissions, 0)}{stat('Overall SEC', r.sec.toe, 4)}{stat('Overall SEC', r.sec.kcalKg, 1)}
        {stat('Carbon intensity', r.sec.intensity, 3)}{stat('Electrical SEC', r.sec.electrical, 1)}{stat('Accepted savings', r.encon.savings, 2)}{stat('Oven efficiency', r.oven.efficiency, 1)}
      </div>
      <div className="two">
        {card('Energy share by source (TOE)', c.share)}{card('Energy by source', c.toe)}
        {card('Production against energy', c.monthly)}{card('Monthly Scope 2', c.scope2)}
        {card('Machine share', c.machineShare)}{card('Highest consuming machine', c.machineBars)}
        {card('Emissions by scope', c.scopes)}
        {card('Line-wise electrical SEC', c.lineSec)}
        <section className="card"><h2>Line-wise specific energy</h2><Table head={['Line', 'Production (MT)', 'Electrical SEC (kWh/MT)', 'Thermal SEC (kcal/kg)']} rows={r.lineSec.map((l) => [l.name, l.production, l.electrical?.value ?? null, l.thermal?.value ?? null])} /></section>
        <section className="card"><h2>Reconciliation checks</h2><Table head={['Check', 'Reference', 'Compared', 'Difference %']} rows={r.reconciliation.map((x) => [x.item, x.reference, x.checked, x.percent === null ? null : Number(x.percent.toFixed(2))])} /></section>
        <section className="card"><h2>Motor loading</h2><Table head={['Motor', 'Electrical loading % (simple)', 'Motor load % (BEE method)', 'Remark']} rows={r.motors.map((m) => [m.name, m.loading.value === null ? null : Number(m.loading.value.toFixed(1)), m.bee?.value == null ? null : Number(m.bee.value.toFixed(1)), m.remark])} /></section>
        <section className="card"><h2>Current against time · {audit.pm.machine || 'no machine'}</h2><p className={r.pm.breaches.length ? 'problem' : 'muted'}>{r.pm.breaches.length} readings outside limits</p>{currentChart(audit, r.pm)}</section>
      </div>
      <Scope3Box result={r} />
    </>
  )
}

import { useMemo } from 'react'
import { Plot } from '../demo/charts.jsx'
import { VERIFY, fmt } from './calc.js'

export const PALETTE = ['#157a52', '#2f7f9e', '#c0851a', '#6b5b95', '#2fbf78', '#8a958f', '#26463b', '#d9a441']

// Missing data leaves the cell empty; calculations and headline figures flag it instead.
export const Value = ({ v, dp }) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? fmt(v, dp) : v)
export const Flag = ({ children }) => <mark className="flag">{VERIFY}{children}</mark>

export const Calc = ({ c }) => (
  <li className="calc">
    <b>{c.label}</b>
    <span>Formula: {c.formula}</span>
    <span>Inputs: {c.substitution}</span>
    <span>Result: {c.value === null ? <Flag /> : <strong><Value v={c.value} dp={c.dp} /> {c.unit}</strong>}</span>
  </li>
)
export const Calcs = ({ items, title = 'Worked calculations' }) => (
  <div className="calcs"><h4>{title}</h4><ul>{items.filter(Boolean).map((c, i) => <Calc key={i} c={c} />)}</ul></div>
)

export function Table({ head, rows, caption, wide }) {
  return (
    <div className="scroll">
      <table className={wide ? 'grid wide' : 'grid'}>
        {caption && <caption>{caption}</caption>}
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}><Value v={v} /></td>)}</tr>)
            : <tr><td colSpan={head.length}>No entries yet.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

const round = (v) => (v === null ? null : Number(v.toFixed(2)))
const axis = (text, extra) => ({ title: { display: true, text }, beginAtZero: true, ...extra })

function Chart({ spec, label }) {
  const key = JSON.stringify(spec)
  const config = useMemo(() => JSON.parse(key), [key])
  return <Plot config={config} label={label} />
}

export const share = (labels, values, label) => <Chart label={label} spec={{ type: 'doughnut', data: { labels, datasets: [{ data: values.map(round), backgroundColor: PALETTE }] }, options: { cutout: 0, animation: false } }} />

export const bars = (labels, datasets, unit, label, { colors, stacked } = {}) => <Chart label={label} spec={{
  type: 'bar',
  data: { labels, datasets: datasets.map(([name, values], i) => ({ label: name, data: values.map(round), backgroundColor: colors?.[i] ?? PALETTE[i] })) },
  options: { animation: false, scales: { x: { stacked: Boolean(stacked) }, y: axis(unit, { stacked: Boolean(stacked) }) } },
}} />

export const lines = (labels, series, label) => {
  const scales = {}
  const datasets = series.map(([name, values, unit, color, dashed], i) => {
    scales[unit] ??= axis(unit, { position: Object.keys(scales).length ? 'right' : 'left' })
    return { label: name, data: values.map(round), yAxisID: unit, borderColor: color ?? PALETTE[i], backgroundColor: color ?? PALETTE[i], borderWidth: 2, pointRadius: dashed ? 0 : 3, borderDash: dashed ? [6, 4] : [] }
  })
  return <Chart label={label} spec={{ type: 'line', data: { labels, datasets }, options: { animation: false, scales } }} />
}

export function currentChart(audit, pm) {
  const times = pm.readings.map((r) => r.time)
  const limit = (v) => times.map(() => (v === '' ? null : Number(v)))
  const colors = pm.readings.map((r) => (r.flag ? '#d62828' : '#157a52'))
  return <Chart label={`Current against time with limits; ${pm.breaches.length} readings outside limits`} spec={{
    type: 'line',
    data: { labels: times, datasets: [
      { label: 'Current (A)', data: pm.readings.map((r) => (r.current === '' ? null : Number(r.current))), borderColor: '#157a52', pointBackgroundColor: colors, pointBorderColor: colors, pointRadius: pm.readings.map((r) => (r.flag ? 7 : 3)) },
      { label: 'Upper limit (A)', data: limit(audit.pm.ul), borderColor: '#d62828', borderDash: [6, 4], pointRadius: 0 },
      { label: 'Lower limit (A)', data: limit(audit.pm.ll), borderColor: '#c0851a', borderDash: [6, 4], pointRadius: 0 },
    ] },
    options: { animation: false, scales: { y: axis('Amps') } },
  }} />
}

// Report diagrams drawn as inline SVG so they print sharply. Figures with no data stay blank.
import { VERIFY, fmt, gasSource, num } from './calc.js'

const mt = (v) => (v === null ? VERIFY : `${fmt(v, 0)} MT`)

// Breaks a label into at most `max` lines of about `width` characters.
function wrap(text, width, max = 3) {
  const out = ['']
  for (const word of String(text ?? '').split(/\s+/)) {
    if (out.at(-1) && (out.at(-1) + ' ' + word).length > width) out.push(word)
    else out[out.length - 1] = `${out.at(-1)} ${word}`.trim()
  }
  if (out.length > max) { out.length = max; out[max - 1] += '…' }
  return out
}

const Lines = ({ x, y, items, className, gap = 13 }) => items.map((t, i) => <text key={i} x={x} y={y + i * gap} className={className}>{t}</text>)

function Box({ x, y, w, h, title, rows = [], tone = '', chars = Math.floor(w / 6.4) }) {
  const head = wrap(title, chars, 2)
  const body = rows.flatMap((r) => wrap(r, chars + 3, 2))
  const start = y + h / 2 - ((head.length + body.length) * 13) / 2 + 10
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" className={tone} />
      <Lines x={x + w / 2} y={start} items={head} className="name" />
      <Lines x={x + w / 2} y={start + head.length * 13} items={body} />
    </g>
  )
}

// A straight or elbowed connector with an arrow head at the last point.
function Arrow({ points, className }) {
  const [a, b] = points.slice(-2)
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  return (
    <g className={className}>
      <path d={`M${points.map((p) => p.join(' ')).join('L')}`} />
      <path d="M-8 -5L0 0L-8 5" transform={`translate(${b[0]},${b[1]}) rotate(${angle})`} />
    </g>
  )
}

const Svg = ({ w, h, label, children }) => <svg viewBox={`0 0 ${w} ${h}`} className="pfd" role="img" aria-label={label}>{children}</svg>

export const onLine = (process, line) => process === line || process.includes(`(${line})`)

export function balance(p) {
  const [input, output, waste] = [num(p.inputQty), num(p.outputQty), num(p.waste)]
  return { input, output, waste, unaccounted: input === null || output === null || waste === null ? null : input - output - waste }
}

// End-to-end product flow with material quantities, line energy and auxiliary units.
export function ProductFlow({ audit, result }) {
  const main = audit.processes.filter((p) => p.auxiliary !== 'Yes')
  const aux = audit.processes.filter((p) => p.auxiliary === 'Yes')
  if (!main.length) return <p>Add processes under Manual input to draw the diagram.</p>
  const step = 232
  const w = Math.max(step * main.length, 696)
  const energy = (machines) => {
    if (!machines.length) return ''
    const total = (k) => machines.reduce((s, m) => s + (num(m[k]) ?? 0), 0)
    return `${fmt(total('kwh') / 1000, 0)} MWh · ${fmt(total('gas'), 0)} SCM`
  }
  const utility = audit.machines.filter((m) => !main.some((p) => onLine(p.name, m.line)))
  const auxW = w / Math.max(aux.length, 1)
  const h = aux.length ? 388 : 262
  return (
    <Svg w={w} h={h} label={`Product flow: ${main.map((p) => p.name).join(' to ')}`}>
      {main.map((p, i) => {
        const b = balance(p)
        const x = i * step + 22
        return (
          <g key={i}>
            <Lines x={x + 85} y={14} items={wrap(energy(audit.machines.filter((m) => onLine(p.name, m.line))) || p.energy, 34, 2)} />
            <Arrow className="energy" points={[[x + 85, 38], [x + 85, 62]]} />
            <Box x={x} y={64} w={170} h={92} title={p.name} rows={[`In: ${mt(b.input)}`, `Out: ${mt(b.output)}`]} />
            <Arrow className="waste" points={[[x + 85, 156], [x + 85, 188]]} />
            <Lines x={x + 85} y={204} items={[`Scrap / waste: ${mt(b.waste)}`, `Unaccounted: ${mt(b.unaccounted)}`]} />
            <Lines x={x + 85} y={236} items={wrap(p.output, 32, 2)} />
            {i < main.length - 1 && <Arrow points={[[x + 170, 110], [x + step - 2, 110]]} />}
          </g>
        )
      })}
      {aux.length > 0 && <>
        <text x={w / 2} y={274} className="name">Auxiliary and non-coil units{utility.length ? ` · utilities total ${energy(utility)}` : ''}</text>
        {aux.map((p, i) => <Box key={i} x={i * auxW + 8} y={286} w={auxW - 16} h={86} tone="aux" title={p.name} rows={[p.output && `Supplies: ${p.output}`, p.energy && `Uses: ${p.energy}`].filter(Boolean)} />)}
      </>}
    </Svg>
  )
}

// Energy entering one machine and, where a heat balance exists, where it goes.
export function EnergyLossFlow({ machine, audit, result }) {
  const elec = num(machine.kwh) === null ? null : (num(machine.kwh) * 860) / 1e6
  const gas = num(machine.gas) === null ? null : (num(machine.gas) * (num(gasSource(audit)?.gcv) ?? NaN)) / 1e6
  const mk = (v) => (v === null ? VERIFY : `${fmt(v, 0)} Million kcal`)
  const eff = audit.oven.name === machine.name ? result.oven.efficiency.value : null
  const useful = eff === null || gas === null ? null : (gas * eff) / 100
  return (
    <Svg w={760} h={150} label={`Energy and loss flow for ${machine.name}`}>
      <Box x={8} y={12} w={200} h={56} tone="aux" title="Electricity" rows={[mk(elec)]} />
      <Box x={8} y={82} w={200} h={56} tone="aux" title="Fuel (gas)" rows={[mk(gas)]} />
      <Arrow className="energy" points={[[208, 40], [250, 40], [250, 66], [286, 66]]} />
      <Arrow className="energy" points={[[208, 110], [250, 110], [250, 84], [286, 84]]} />
      <Box x={288} y={40} w={184} h={70} title={machine.name} rows={[`Total ${mk(machine.energy.value)}`]} />
      <Arrow points={[[472, 62], [510, 62], [510, 40], [548, 40]]} />
      <Arrow className="waste" points={[[472, 88], [510, 88], [510, 110], [548, 110]]} />
      <Box x={550} y={12} w={202} h={56} title={useful === null ? 'Useful energy' : `Useful heat ${fmt(eff, 1)} %`} rows={[useful === null ? VERIFY : mk(useful)]} />
      <Box x={550} y={82} w={202} h={56} tone="loss" title={useful === null ? 'Losses' : `Fuel heat losses ${fmt(100 - eff, 1)} %`} rows={[useful === null ? VERIFY : mk(gas - useful)]} />
    </Svg>
  )
}

export function MassFlow({ machine }) {
  const v = [num(machine.mfaIn), num(machine.mfaOut), num(machine.mfaWaste)]
  return (
    <Svg w={760} h={150} label={`Material flow for ${machine.name}`}>
      <Box x={8} y={30} w={190} h={60} tone="aux" title="Material input" rows={[mt(v[0])]} />
      <Arrow points={[[198, 60], [284, 60]]} />
      <Box x={286} y={26} w={188} h={68} title={machine.name} rows={[machine.line]} />
      <Arrow points={[[474, 60], [560, 60]]} />
      <Box x={562} y={30} w={190} h={60} title="Good output" rows={[mt(v[1])]} />
      <Arrow className="waste" points={[[350, 94], [350, 122], [286, 122]]} />
      <text x={190} y={126}>Waste / scrap: {mt(v[2])}</text>
      <Arrow className="waste" points={[[410, 94], [410, 122], [474, 122]]} />
      <text x={600} y={126}>Unaccounted: {mt(machine.mfa?.unaccounted.value ?? null)}</text>
    </Svg>
  )
}

export function LcaBoundary({ audit, result }) {
  const main = audit.processes.filter((p) => p.auxiliary !== 'Yes').map((p) => p.name)
  const per = (c, unit) => (c.value === null ? VERIFY : `${fmt(c.value, 1)} ${unit}`)
  return (
    <Svg w={900} h={262} label="Life cycle assessment system boundary">
      <rect x={196} y={36} width={508} height={186} rx="10" className="boundary" />
      <text x={450} y={54} className="name">System boundary: gate-to-gate</text>
      <Box x={220} y={66} w={460} h={56} tone="aux" title="Site energy inputs" rows={[`${result.sources.filter((s) => s.category !== 'captive').map((s) => s.name).join(', ')}`]} chars={72} />
      <Arrow className="energy" points={[[450, 122], [450, 142]]} />
      <Box x={220} y={144} w={460} h={66} title="Production processes" rows={[main.join(' → ') || VERIFY]} chars={72} />
      <Box x={8} y={144} w={156} h={66} tone="out" title="Upstream (outside)" rows={['Steel, zinc, paint, inbound transport']} />
      <Arrow points={[[164, 177], [218, 177]]} />
      <Box x={736} y={144} w={156} h={66} tone="out" title="Downstream (outside)" rows={['Dispatch, use, end of life']} />
      <Arrow points={[[680, 177], [734, 177]]} />
      <Arrow className="waste" points={[[450, 210], [450, 238]]} />
      <text x={450} y={254}>Per functional unit: {per(result.lca.gwp, 'kg CO2e/MT')} · {per(result.lca.ced, 'MJ/MT')}</text>
    </Svg>
  )
}

export function DiagnosticFlow({ audit, result }) {
  const count = (flag) => result.pm.breaches.filter((b) => b.flag === flag).length
  return (
    <Svg w={900} h={330} label="Anomaly and performance diagnostic flowchart">
      <Box x={330} y={6} w={240} h={52} title="Log current, kW, PF, THD, V" rows={[`${audit.pm.hours || VERIFY} h on ${audit.pm.machine || VERIFY}`]} />
      <Arrow points={[[450, 58], [450, 78]]} />
      <Box x={330} y={80} w={240} h={52} tone="decision" title="Current within LL to UL?" rows={[`LL ${audit.pm.ll || VERIFY} A · UL ${audit.pm.ul || VERIFY} A`]} />
      <Arrow points={[[330, 106], [150, 106], [150, 150]]} />
      <text x={240} y={99}>Above UL ({count('Above UL')})</text>
      <Arrow points={[[570, 106], [750, 106], [750, 150]]} />
      <text x={660} y={99}>Below LL ({count('Below LL')})</text>
      <Arrow points={[[450, 132], [450, 150]]} />
      <text x={478} y={145}>Yes</text>
      <Box x={30} y={152} w={240} h={78} tone="loss" title="Overload checks" rows={['Mechanical binding, blocked flow', 'Voltage unbalance, high THD']} />
      <Box x={330} y={152} w={240} h={78} title="Normal operation" rows={['Trend current, PF and THD', 'Repeat at planned interval']} />
      <Box x={630} y={152} w={240} h={78} tone="loss" title="Under-load checks" rows={['Idle running, belt slip, dry run', 'Process interruption, sensor fault']} />
      <Arrow points={[[150, 230], [150, 276], [328, 276]]} />
      <Arrow points={[[750, 230], [750, 276], [572, 276]]} />
      <Arrow points={[[450, 230], [450, 250]]} />
      <Box x={330} y={252} w={240} h={70} title="Verify cause, act, re-log" rows={['Record action and confirm readings return inside limits']} />
    </Svg>
  )
}

export function Roadmap({ result }) {
  const groups = [['Short', 'Immediate / Short (under 6 months)'], ['Mid', 'Mid (6 to 18 months)'], ['Long', 'Long (over 18 months)']]
    .map(([key, title]) => [title, result.encon.list.filter((m) => m.category === key).sort((a, b) => (a.payback.value ?? Infinity) - (b.payback.value ?? Infinity))])
  const rows = Math.max(1, ...groups.map(([, list]) => list.length))
  return (
    <Svg w={900} h={80 + rows * 88} label="ENCON prioritisation and implementation roadmap">
      {groups.map(([title, list], i) => (
        <g key={title}>
          <Box x={i * 305 + 4} y={6} w={282} h={46} tone="decision" title={title} />
          {i < 2 && <Arrow points={[[i * 305 + 286, 29], [i * 305 + 307, 29]]} />}
          {(list.length ? list : [null]).map((m, j) => (
            <g key={j}>
              <Arrow points={[[i * 305 + 145, 52 + j * 88], [i * 305 + 145, 68 + j * 88]]} />
              <Box x={i * 305 + 4} y={70 + j * 88} w={282} h={72} tone={m ? '' : 'out'} title={m ? m.title : 'No accepted measure'}
                rows={m ? [`Rs ${fmt(m.savings.value) || VERIFY} Lakh/yr · payback ${fmt(m.payback.value, 1) || VERIFY} months`] : []} />
            </g>
          ))}
        </g>
      ))}
    </Svg>
  )
}

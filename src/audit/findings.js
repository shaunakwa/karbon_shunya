// Key findings and the conclusion are written by code from the computed results, never by the AI,
// so every number here is the same number the dashboard shows.
import { VERIFY, fmt, num } from './calc.js'

export const ENERGY_NOTE = 'Fuel used as raw material is not counted. Captive power is counted under the fuel that made it.'

// "Electricity 34% · Gas 65% · Diesel 1%"
export const splitLine = (split) => split.map((x) => `${x.name} ${x.percent < 0.5 ? '<1' : fmt(x.percent, 0)}%`).join(' · ')

const known = (c) => c && c.value !== null && c.value !== undefined

export function keyFindings(a, r) {
  const e = r.encon
  const list = []
  const put = (text) => { if (text) list.push(text) }
  if (known(r.toe)) put(`Total energy consumed (grid electricity + fuels burnt) in FY ${a.meta.fy} was ${fmt(r.toe.value, 0)} TOE (${fmt(r.mkcal.value, 0)} Million kcal)${r.energySplit.length ? `: ${splitLine(r.energySplit)}` : ''}.`)
  if (known(r.emissions)) put(`Scope 1 + Scope 2 emissions were ${fmt(r.emissions.value, 0)} tCO2e (Scope 1 ${fmt(r.scope1.value, 0)}, Scope 2 ${fmt(r.scope2.value, 0)}). Scope 3 is a separate value-chain estimate${known(r.scope3) ? ` of ${fmt(r.scope3.value, 0)} tCO2e` : ''} and is not added to this figure.`)
  if (known(r.sec.toe)) put(`Overall specific energy consumption was ${fmt(r.sec.toe.value, 4)} TOE/MT${known(r.baselineSec) && num(a.company.baselineSec) !== null ? `, which is ${fmt(Math.abs(r.baselineSec.value), 1)} % ${r.baselineSec.value <= 0 ? 'below' : 'above'} the baseline of ${a.company.baselineSec} TOE/MT` : ''}.`)
  const worst = r.lineSec.filter((l) => known(l.electrical)).sort((x, y) => y.electrical.value - x.electrical.value)[0]
  if (worst && r.lineSec.length > 1) put(`${worst.name} has the highest electrical SEC at ${fmt(worst.electrical.value, 1)} kWh/MT.`)
  const top = r.machines.find((m) => m.highest)
  if (top && known(top.share)) put(`${top.name} is the highest energy consumer, at ${fmt(top.share.value, 1)} % of the listed machines.`)
  if (known(r.oven.efficiency) && known(r.oven.gap)) put(`${a.oven.name || 'The oven'} runs at ${fmt(r.oven.efficiency.value, 1)} % efficiency by the indirect method, ${r.oven.gap.value > 0 ? `${fmt(r.oven.gap.value, 1)} points below` : 'at or above'} its benchmark of ${a.oven.benchmark} %.`)
  const under = r.motors.filter((m) => m.band === 'Under Loading')
  if (r.motors.length) put(under.length ? `${under.length} of ${r.motors.length} motors are under loaded (below 70 % motor load): ${under.map((m) => m.name).join(', ')}.` : `None of the ${r.motors.length} motors studied is under loaded.`)
  if (num(a.power.pfOld) !== null && num(a.power.pfNew) !== null && num(a.power.pfOld) < num(a.power.pfNew)) put(`Power factor is ${a.power.pfOld} against a target of ${a.power.pfNew}; about ${fmt(r.power.needed.value, 0)} kvar of capacitors would close the gap.`)
  if (r.pm.breaches.length) put(`${r.pm.breaches.length} current readings on ${a.pm.machine} are outside the UL/LL band.`)
  if (e.list.length && known(e.savings)) put(`${e.list.length} accepted energy conservation measures save Rs ${fmt(e.savings.value, 1)} lakh a year and ${known(e.co2) ? `${fmt(e.co2.value, 0)} tCO2e` : VERIFY}, for an investment of Rs ${known(e.investment) ? fmt(e.investment.value, 1) : VERIFY} lakh${known(e.payback) ? ` (payback ${fmt(e.payback.value, 0)} months)` : ''}.`)
  const prev = r.previous.filter((p) => known(p.realisation))
  if (prev.length) put(`Of ${r.previous.length} measures from the previous audit, ${r.previous.filter((p) => p.status === 'Implemented').length} are implemented; the realised saving is ${fmt(prev.reduce((t, p) => t + p.realisation.value, 0) / prev.length, 0)} % of the estimate on average.`)
  if (known(r.cost) && list.length < 6) put(`Total energy cost for the year was Rs ${fmt(r.cost.value, 1)} lakh.`)
  if (known(r.utilisation) && list.length < 6) put(`Capacity utilisation was ${fmt(r.utilisation.value, 1)} %.`)
  if (r.missing.length) put(`${r.missing.length} calculations are still waiting for data and are marked ${VERIFY}.`)
  return list.slice(0, 10)
}

// 150 to 250 words, in four short paragraphs, from computed values only.
export function conclusion(a, r) {
  const e = r.encon
  const m = a.meta
  const f = (c, dp = 0) => (known(c) ? fmt(c.value, dp) : VERIFY)
  const gaps = r.gaps.slice(0, 2).join(' ')
  return [
    `This report covers ${m.client}, ${m.location || VERIFY}, for FY ${m.fy}. The plant consumed ${f(r.toe)} TOE of energy (${f(r.mkcal)} Million kcal)${r.energySplit.length ? `, split as ${splitLine(r.energySplit)}` : ''}. Output was ${a.company.output || VERIFY} MT, giving an overall specific energy consumption of ${f(r.sec.toe, 4)} TOE/MT.`,
    `Scope 1 and Scope 2 emissions came to ${f(r.emissions)} tCO2e: direct fuel burning (Scope 1) ${f(r.scope1)} tCO2e and purchased electricity (Scope 2) ${f(r.scope2)} tCO2e. Scope 3 is shown separately as an estimate of ${f(r.scope3)} tCO2e. It uses standard default factors that the auditor must still verify with site and supplier data, so it is never added to Scope 1 and 2.`,
    `The audit proposes ${e.list.length} energy conservation measures worth Rs ${f(e.savings, 1)} lakh a year. They save ${f(e.toe)} TOE and ${f(e.co2)} tCO2e a year for an investment of Rs ${f(e.investment, 1)} lakh, an investment-weighted payback of ${f(e.payback)} months. ${gaps}`.trim(),
    `These findings depend on the data supplied by the plant. ${r.missing.length ? `${r.missing.length} calculations still wait for data and are marked ${VERIFY}. ` : ''}The report stays a draft until the accredited energy auditor signs it off, and the worked calculations are in Annexure B.`,
  ]
}

// Gas is measured in standard cubic metres (SCM). Audits saved before this change used MMBTU; this converts them once.
// 1 MMBTU = 252,000 kcal. With the GCV set to 10,000 kcal/SCM that is 25.2 SCM, so energy and emissions stay the same.
export const SCM_PER_MMBTU = 25.2
const LEGACY_UNIT = 'MMBTU'
const scaled = (v, f, dp = 3) => (String(v ?? '').trim() === '' || !Number.isFinite(Number(String(v).replaceAll(',', ''))) ? v : String(Number((Number(String(v).replaceAll(',', '')) * f).toFixed(dp))))

export function toMetricGas(audit) {
  const gasSources = audit.sources?.filter((s) => s.unit === LEGACY_UNIT) ?? []
  const gas = gasSources.length > 0 || audit.encon?.some((m) => m.thermalUom === LEGACY_UNIT)
  const oldField = audit.processes?.some((p) => 'energy' in p)
  if (!gas && !oldField) return audit
  const up = (v) => scaled(v, SCM_PER_MMBTU, 2)
  const down = (v) => scaled(v, 1 / SCM_PER_MMBTU, 3)
  return {
    ...audit,
    // The old "Energy" field in the process flow is now "Utility".
    processes: audit.processes?.map(({ energy, ...p }) => (energy === undefined ? p : { ...p, utility: p.utility ?? energy })),
    monthly: gas ? audit.monthly.map((m) => ({ ...m, gas: up(m.gas) })) : audit.monthly,
    sources: audit.sources.map((s) => (s.unit !== LEGACY_UNIT ? s : {
      ...s, unit: 'SCM', qty: up(s.qty), qtyPower: up(s.qtyPower), qtyProcess: up(s.qtyProcess), qtyRaw: up(s.qtyRaw),
      gcv: down(s.gcv), ef: down(s.ef), rate: down(s.rate),
    })),
    machines: gas ? audit.machines.map((m) => ({ ...m, gas: up(m.gas) })) : audit.machines,
    encon: audit.encon?.map((m) => (m.thermalUom !== LEGACY_UNIT ? m : { ...m, thermalUom: 'SCM', thermalQty: up(m.thermalQty), thermalGcv: down(m.thermalGcv), thermalEf: down(m.thermalEf), thermalRate: down(m.thermalRate) })),
    previous: gas ? audit.previous?.map((p) => ({ ...p, actualThermal: up(p.actualThermal) })) : audit.previous,
  }
}

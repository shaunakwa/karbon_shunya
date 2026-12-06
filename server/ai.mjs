import { readFileSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { compute, num } from '../src/audit/calc.js'

const text = { type: 'string' }
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const list = (items) => ({ type: 'array', items })
export const SCHEMA = object({
  executiveSummary: text,
  performanceGaps: list(text),
  processOverviews: list(object({ name: text, overview: text })),
  deviationAnalysis: text,
  anomalies: list(object({ time: text, breach: text, rootCauses: text, actions: text })),
  lcaInterpretation: text,
  enconSuggestions: list(object({
    title: text, category: { type: 'string', enum: ['Short', 'Mid', 'Long'] }, machine: text, existing: text, proposed: text,
    savingType: { type: 'string', enum: ['electrical', 'thermal'] }, savingPercent: { type: 'number' }, basis: text, issues: text,
  })),
  generalTips: list(object({ area: text, tip: text })),
  templateSections: list(object({ heading: text, content: text })),
  scope2Insights: text,
  scope3Insights: text,
  mfaInterpretation: text,
  uncertaintyNote: text,
  machineRemarks: list(object({ machine: text, diagnosis: text, efficiency: text, execution: text, circularity: text })),
})

// Round as the report does, so the drafted text quotes the same figures.
const rounded = (_, v) => (typeof v === 'number' ? Number(v.toFixed(Math.abs(v) < 1 ? 4 : 2)) : v)
const payload = (audit) => JSON.stringify(facts(audit), rounded)
const brief = (c) => (c ? { value: c.value, unit: c.unit } : null)

// Only what the drafting needs: inputs and code-computed results.
export function facts(audit) {
  const r = compute(audit)
  return {
    plant: { client: audit.meta.client, location: audit.meta.location, financialYear: audit.meta.fy, products: audit.meta.products },
    company: audit.company,
    processes: audit.processes,
    totals: { energy: brief(r.mkcal), toe: brief(r.toe), scope1: brief(r.scope1), scope2: brief(r.scope2), total: brief(r.emissions), scope3: brief(r.scope3), allScopes: brief(r.allScopes), energyCostRsLakh: brief(r.cost), utilisation: brief(r.utilisation), baselineChange: brief(r.baseline), secBaselineToePerMt: num(audit.company.baselineSec), secChange: brief(r.baselineSec) },
    illustrativeSampleData: Boolean(audit.meta.sample),
    scope3ByCategory: r.byCategory,
    scope3Activities: r.scope3Rows.map((s) => ({ activity: s.activity, quantity: num(s.quantity), unit: s.unit, factor: num(s.ef), tco2e: s.co2.value, factorStatus: s.status })),
    lineSpecificEnergy: r.lineSec.map((l) => ({ line: l.name, productionMt: l.production, electricalKwhPerMt: l.electrical?.value ?? null, thermalKcalPerKg: l.thermal?.value ?? null })),
    reconciliation: r.reconciliation.map(({ item, reference, checked, difference, percent, unit }) => ({ item, reference, checked, difference, percent, unit })),
    performanceGapsFromCode: r.gaps,
    previousAuditMeasures: r.previous.map((p) => ({ measure: p.measure, status: p.status, estimatedRsLakh: num(p.estSaving), achievedRsLakh: p.achieved?.value ?? null, remarks: p.remarks })),
    specificEnergy: Object.fromEntries(Object.entries(r.sec).map(([k, v]) => [k, brief(v)])),
    sources: r.sources.map((s) => ({ name: s.name, quantity: s.quantity, unit: s.unit, toe: s.toe.value, tco2e: s.co2.value })),
    machines: r.machines.map((m) => ({ name: m.name, line: m.line, kwhPerYear: num(m.kwh), gasScmPerYear: num(m.gas), energyMillionKcal: m.energy.value, sharePercent: m.share.value, tco2e: m.co2.value, lifeCycleStage: m.lifeStage || null, nineRChosen: m.nineR || null, materialInMt: num(m.mfaIn), goodOutputMt: num(m.mfaOut), wasteMt: num(m.mfaWaste), unaccountedMt: m.mfa?.unaccounted.value ?? null, kgCo2ePerMtBefore: m.lca.kg.value, kgCo2ePerMtAfter: m.lca.after.value, perTonneBasis: m.lca.basis })),
    motors: r.motors.map((m) => ({ name: m.name, electricalLoadingPercent: m.loading.value, beeMotorLoadPercent: m.bee?.value ?? null, band: m.band, remark: m.remark })),
    oven: { name: audit.oven.name, efficiencyPercent: r.oven.efficiency.value, benchmarkPercent: num(audit.oven.benchmark), excessAirPercent: r.oven.excess.value, losses: r.oven.losses.map((l) => ({ name: l.label, percent: l.value })) },
    power: { pfNow: num(audit.power.pfOld), pfTarget: num(audit.power.pfNew), capacitorKvar: r.power.needed.value },
    maintenance: { machine: audit.pm.machine, upperLimitA: num(audit.pm.ul), lowerLimitA: num(audit.pm.ll), flagged: r.pm.breaches },
    acceptedMeasures: r.encon.list.map((m) => ({ title: m.title, machine: m.equipment, category: m.category, savingTOE: m.toe.value, co2Reduction: m.co2.value, savingRsLakh: m.savings.value, investmentRsLakh: num(m.investment), paybackMonths: m.payback.value })),
    lca: { ...audit.lca, gwp: brief(r.lca.gwp), cumulativeEnergy: brief(r.lca.ced), hotspot: r.lca.hotspot },
    dataQualityNotes: audit.quality,
    uploadedReportFormat: audit.template?.text?.slice(0, 20000) || null,
  }
}

const instructions = () => readFileSync(new URL('./prompt.md', import.meta.url), 'utf8')
const stamp = (body, model, audit) => {
  const parsed = JSON.parse(body)
  return { ...parsed, unverifiedFigures: unmatched(parsed, audit), model, generatedAt: new Date().toISOString() }
}

// Numbers quoted in the drafted text that appear nowhere in the facts sent to the model.
// AI saving percentages and template text are the model's own, so they are not checked.
export function unmatched(draftText, audit) {
  const pattern = /(?<![A-Za-z\d.,-])\d[\d,]*(?:\.\d+)?/g
  const known = (payload(audit).match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  const found = new Set()
  const walk = (value) => {
    if (typeof value === 'string') {
      for (const token of value.match(pattern) ?? []) {
        const plain = token.replaceAll(',', '').replace(/\.$/, '')
        const n = Number(plain)
        const decimals = plain.split('.')[1]?.length ?? 0
        if ((decimals === 0 && (n <= 100 || (n >= 1990 && n <= 2100))) || known.some((k) => Math.abs(k - n) <= 0.5 * 10 ** -decimals + 1e-9)) continue
        found.add(token.replace(/[,.]$/, ''))
      }
    } else if (value && typeof value === 'object') Object.values(value).forEach(walk)
  }
  const { enconSuggestions, templateSections, ...checked } = draftText
  walk(checked)
  return [...found].slice(0, 40)
}
const fail = (status, message) => Object.assign(new Error(message), { status })

// Claude is used when its key is set; otherwise the free Gemini tier, which suits testing.
export const provider = () => (process.env.ANTHROPIC_API_KEY ? 'Claude' : process.env.GEMINI_API_KEY ? 'Google Gemini' : null)

export async function draft(audit) {
  if (!provider()) throw fail(400, 'No API key. Add ANTHROPIC_API_KEY or GEMINI_API_KEY to .env and restart the server.')
  return process.env.ANTHROPIC_API_KEY ? claude(audit) : gemini(audit)
}

// Busy or rate-limited models are common on Gemini, so try the next one before giving up.
async function gemini(audit) {
  const models = [...new Set([process.env.GEMINI_MODEL || 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-lite-latest'])]
  const deadline = AbortSignal.timeout(280000)
  let last
  for (const model of models) {
    try { return await ask(audit, model, deadline) } catch (e) {
      if (!e.busy) throw e
      last = e
    }
  }
  throw last
}

async function ask(audit, model, signal) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions() }] },
      contents: [{ role: 'user', parts: [{ text: payload(audit) }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 48000 },
    }),
    signal,
  }).catch((e) => { throw fail(502, `Could not reach Gemini: ${e.message}`) })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const busy = [429, 500, 503].includes(res.status)
    throw Object.assign(fail(502, res.status === 429 ? 'Gemini quota or rate limit reached. Wait a minute and try again.'
      : busy ? 'Gemini is overloaded. Try again in a minute.'
      : `Gemini API error ${res.status}: ${data?.error?.message ?? 'no details'}`), { busy })
  }
  const candidate = data?.candidates?.[0]
  if (candidate?.finishReason === 'MAX_TOKENS') throw fail(502, 'The draft was cut off. Try with a shorter uploaded format.')
  const body = candidate?.content?.parts?.filter((p) => p.text && !p.thought).map((p) => p.text).join('')
  if (!body) throw fail(502, `Gemini returned no draft (${candidate?.finishReason ?? data?.promptFeedback?.blockReason ?? 'unknown reason'}).`)
  try { return stamp(body, data.modelVersion ?? model, audit) } catch { throw fail(502, 'Gemini returned text that is not valid JSON. Run it again.') }
}

async function claude(audit) {
  const model = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'
  const client = new Anthropic()
  const message = await client.beta.messages.stream({
    model,
    max_tokens: 64000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: instructions(),
    messages: [{ role: 'user', content: payload(audit) }],
  }).finalMessage()
  if (message.stop_reason === 'refusal') throw new Error('The model declined this request.')
  if (message.stop_reason === 'max_tokens') throw new Error('The draft was cut off. Try with a shorter uploaded format.')
  const body = message.content.filter((b) => b.type === 'text').at(-1)?.text
  if (!body) throw new Error('The model returned no draft.')
  return stamp(body, message.model, audit)
}

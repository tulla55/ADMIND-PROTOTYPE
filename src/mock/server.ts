// In-browser mock of the AdMind API (/api/v1).
// One metrics endpoint that always returns coverage, one error format, and permissions worked out on the server side.
import type { Transport } from '@/api/client'
import type {
  Alert, Campaign, CampaignDetail, Connection, Coverage, CostMode, Dimension, ErrorCode, ExportJob, HealthState,
  Insight, Me, MetricKey, MetricRow, MetricsResponse, Pacing, PermissionKey, ProviderKey, SyncRun, Target, Workspace,
  AlertRule, AlertRuleInput, RuleCondition, SavedReport, SavedReportInput,
} from '@/api/types'
import {
  ALL_PERMISSIONS, DATA_THROUGH, FX_TO_DISPLAY, ORG_MARKUP_PCT, TODAY, accounts, addDays, campaigns, daysBetween, facts, hash,
  invitations, notificationSettings, reportPacks, roles, targets, uploads, users, workspaces,
} from './seed'

// ---------- helpers ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let reqSeq = 1000
class HttpError extends Error {
  status: number
  code: ErrorCode
  details?: Record<string, unknown>
  constructor(status: number, code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}
const fail = (status: number, code: ErrorCode, message: string, details?: Record<string, unknown>): never => {
  throw new HttpError(status, code, message, details)
}

const STORAGE_KEY = 'admind.mockUser'
export function getMockUserId() {
  try { return localStorage.getItem(STORAGE_KEY) ?? 'u_antony' } catch { return 'u_antony' }
}
export function setMockUserId(id: string) {
  try { localStorage.setItem(STORAGE_KEY, id) } catch { /* storage unavailable */ }
}

const severity: HealthState[] = ['ok', 'partial', 'stale', 'no_data', 'error']
const worst = (states: HealthState[]): HealthState =>
  states.length ? states.reduce((a, b) => (severity.indexOf(b) > severity.indexOf(a) ? b : a), 'ok' as HealthState) : 'no_data'

// ---------- permissions (server-side resolution) ----------
const ORG_LEVEL: PermissionKey[] = ['workspaces.create', 'admin.connections', 'admin.assign_accounts', 'admin.roles', 'admin.users', 'admin.workspace_access', 'admin.invitations', 'admin.notifications', 'billing.view', 'nav.settings']

function resolvePermissions(userId: string): Me['permissions'] {
  const u = users.find((x) => x.id === userId)!
  const union = new Set<PermissionKey>(u.roleIds.flatMap((r) => roles.find((x) => x.id === r)?.permissions ?? []))
  const isSuper = u.roleIds.includes('r_super')
  const grants = isSuper ? workspaces.map((w) => w.slug) : u.workspaces
  const out: Me['permissions'] = { '*': [...union].filter((p) => ORG_LEVEL.includes(p)) }
  for (const slug of grants) {
    const lim = u.clientLimits[slug]
    out[slug] = [...union].filter((p) => {
      if (ORG_LEVEL.includes(p)) return false
      if (lim && !lim.exports && p === 'reports.export') return false
      if (lim && !lim.insights && p === 'analytics.insights.view') return false
      return true
    })
  }
  return out
}
function requirePerm(slug: string, perm: PermissionKey) {
  const p = resolvePermissions(getMockUserId())
  const scope = ORG_LEVEL.includes(perm) ? p['*'] : p[slug]
  if (!scope) fail(404, 'NOT_FOUND', `workspace ${slug} not granted`)
  if (!scope!.includes(perm)) fail(403, 'FORBIDDEN', `missing ${perm}`)
}

// ---------- workspace helpers ----------
const accountsFor = (slug: string) => accounts.filter((a) => a.workspace === slug)
function coverageFor(slug: string, platform?: ProviderKey[]): Coverage {
  const accs = accountsFor(slug).filter((a) => !platform?.length || platform.includes(a.provider))
  const adAccs = accs.filter((a) => ['meta', 'google_ads', 'tiktok', 'eskimi'].includes(a.provider))
  const through = facts.filter((f) => f.workspace === slug).reduce<string | null>((m, f) => (!m || f.date > m ? f.date : m), null)
  return {
    dataThrough: through,
    health: worst(adAccs.map((a) => a.state)),
    accounts: accs.map((a) => ({ id: a.id, name: a.name, provider: a.provider, state: a.state, reason: a.reason, lastSuccessAt: a.lastSuccessAt })),
  }
}
function toWorkspace(w: (typeof workspaces)[number]): Workspace {
  const cov = coverageFor(w.slug)
  return { ...w, health: cov.accounts.length ? cov.health : 'no_data', dataThrough: cov.dataThrough, connectedSources: [...new Set(accountsFor(w.slug).map((a) => a.provider))] }
}
const getWs = (slug: string) => workspaces.find((w) => w.slug === slug) ?? fail(404, 'NOT_FOUND', `no workspace ${slug}`)

// ---------- metrics engine ----------
const BREAKDOWN: Record<'age' | 'city' | 'placement', { v: string; s: number }[]> = {
  age: [{ v: '18–24', s: 0.22 }, { v: '25–34', s: 0.36 }, { v: '35–44', s: 0.24 }, { v: '45–54', s: 0.12 }, { v: '55+', s: 0.06 }],
  city: [{ v: 'Nairobi', s: 0.48 }, { v: 'Mombasa', s: 0.14 }, { v: 'Kisumu', s: 0.1 }, { v: 'Nakuru', s: 0.09 }, { v: 'Eldoret', s: 0.07 }, { v: 'Other', s: 0.12 }],
  placement: [{ v: 'Feed', s: 0.44 }, { v: 'Stories', s: 0.21 }, { v: 'Reels', s: 0.18 }, { v: 'Search', s: 0.1 }, { v: 'Display', s: 0.07 }],
}
const bucket = (date: string, grain: string) => {
  if (grain === 'month') return `${date.slice(0, 7)}-01`
  if (grain === 'week') {
    const d = new Date(`${date}T00:00:00Z`)
    const dow = (d.getUTCDay() + 6) % 7
    return addDays(date, -dow)
  }
  return date
}
interface Acc { impressions: number; clicks: number; spendUsd: number; spendBilledUsd: number; conversions: number; videoViews: number; installs: number; leads: number }
const zero = (): Acc => ({ impressions: 0, clicks: 0, spendUsd: 0, spendBilledUsd: 0, conversions: 0, videoViews: 0, installs: 0, leads: 0 })
const campaignById = new Map(campaigns.map((c) => [c.id, c]))

function finalize(a: Acc, metrics: MetricKey[], cost: CostMode, fx: number): Partial<Record<MetricKey, number>> {
  const media = a.spendUsd * fx
  const billed = a.spendBilledUsd * fx
  const spend = cost === 'media' ? media : billed
  const all: Record<MetricKey, number> = {
    spend, spend_media: media, spend_billed: billed,
    impressions: a.impressions, clicks: a.clicks,
    ctr: a.impressions ? (a.clicks / a.impressions) * 100 : 0,
    cpc: a.clicks ? spend / a.clicks : 0,
    cpm: a.impressions ? (spend / a.impressions) * 1000 : 0,
    conversions: a.conversions, cpa: a.conversions ? spend / a.conversions : 0,
    installs: a.installs, leads: a.leads, video_views: a.videoViews,
    vtr: a.impressions ? (a.videoViews / a.impressions) * 100 : 0,
  }
  const out: Partial<Record<MetricKey, number>> = {}
  for (const m of metrics) out[m] = +all[m].toFixed(m === 'ctr' || m === 'vtr' ? 2 : 2)
  return out
}

function aggregate(slug: string, q: { from: string; to: string; platform?: ProviderKey[]; campaign?: string; campaigns?: string[] }) {
  return facts.filter((f) => f.workspace === slug && f.date >= q.from && f.date <= q.to
    && (!q.platform?.length || q.platform.includes(f.provider))
    && (!q.campaign || f.campaignId === q.campaign)
    && (!q.campaigns || q.campaigns.includes(f.campaignId)))
}
function addFact(acc: Acc, f: (typeof facts)[number], share = 1) {
  const cp = campaignById.get(f.campaignId)!
  acc.impressions += f.impressions * share
  acc.clicks += f.clicks * share
  acc.spendUsd += f.spendUsd * share
  acc.spendBilledUsd += f.spendUsd * (1 + cp.markupPct / 100) * share
  acc.conversions += f.conversions * share
  acc.videoViews += f.videoViews * share
  if (cp.objective === 'installs') acc.installs += f.conversions * share
  if (cp.objective === 'leads') acc.leads += f.conversions * share
}

function metricsQuery(slug: string, qs: Record<string, string>): MetricsResponse {
  getWs(slug)
  const metrics = (qs.metrics || 'spend,impressions,clicks').split(',') as MetricKey[]
  const dims = (qs.dimensions ? qs.dimensions.split(',') : []) as Dimension[]
  const from = qs.from, to = qs.to
  if (!from || !to) fail(422, 'VALIDATION_FAILED', 'from/to required')
  const cost = (qs.cost as CostMode) || 'billed'
  const grain = qs.grain || 'day'
  const platform = qs.platform ? (qs.platform.split(',') as ProviderKey[]) : undefined
  const campaign = qs.campaign || undefined
  const perms = resolvePermissions(getMockUserId())[slug] ?? []
  const effectiveCost: CostMode = perms.includes('cost.billed.view') ? cost : 'billed'
  const fx = FX_TO_DISPLAY

  const rowsIn = aggregate(slug, { from, to, platform, campaign })
  const groups = new Map<string, { dims: Partial<Record<Dimension, string>>; acc: Acc }>()
  const breakdownDim = dims.find((d) => d === 'age' || d === 'city' || d === 'placement') as 'age' | 'city' | 'placement' | undefined
  for (const f of rowsIn) {
    const base: Partial<Record<Dimension, string>> = {}
    for (const d of dims) {
      if (d === 'date') base.date = bucket(f.date, grain)
      if (d === 'platform') base.platform = f.provider
      if (d === 'campaign') base.campaign = f.campaignId
      if (d === 'account') base.account = f.accountId
    }
    const splits = breakdownDim ? BREAKDOWN[breakdownDim].map((b) => ({ ...base, [breakdownDim]: b.v, _s: b.s * (0.9 + (hash(f.campaignId + b.v) % 20) / 100) })) : [{ ...base, _s: 1 }]
    for (const s of splits) {
      const { _s, ...d } = s
      const key = JSON.stringify(d)
      let g = groups.get(key)
      if (!g) { g = { dims: d, acc: zero() }; groups.set(key, g) }
      addFact(g.acc, f, _s)
    }
  }
  const rows: MetricRow[] = [...groups.values()].map((g) => ({ ...g.dims, ...finalize(g.acc, metrics, effectiveCost, fx) }))
  if (dims.includes('date')) rows.sort((a, b) => String(a.date).localeCompare(String(b.date)))
  else if (metrics[0]) rows.sort((a, b) => (b[metrics[0]] ?? 0) - (a[metrics[0]] ?? 0))

  const tot = zero()
  rowsIn.forEach((f) => addFact(tot, f))
  const span = daysBetween(from, to) + 1
  const prevTo = addDays(from, -1), prevFrom = addDays(from, -span)
  const ptot = zero()
  aggregate(slug, { from: prevFrom, to: prevTo, platform, campaign }).forEach((f) => addFact(ptot, f))
  return {
    rows,
    totals: finalize(tot, metrics, effectiveCost, fx),
    previousTotals: finalize(ptot, metrics, effectiveCost, fx),
    coverage: coverageFor(slug, platform),
    meta: { currency: 'USD', cost: effectiveCost, fxRate: fx },
  }
}

// ---------- targets & pacing ----------
const metricToFactKey = (m: MetricKey): keyof Acc =>
  m === 'impressions' ? 'impressions' : m === 'clicks' ? 'clicks' : m === 'video_views' ? 'videoViews'
    : m === 'installs' ? 'installs' : m === 'leads' ? 'leads' : m === 'spend' || m === 'spend_billed' ? 'spendBilledUsd'
      : m === 'spend_media' ? 'spendUsd' : 'conversions'

function pacingFor(t: Target, slug: string): Pacing | null {
  const asOf = DATA_THROUGH
  let pStart: string, pEnd: string, label: string
  if (t.period === 'flight') {
    if (!t.end) return null
    pStart = t.start; pEnd = t.end; label = `Flight ${t.start} → ${t.end}`
  } else if (t.period === 'month') {
    pStart = `${asOf.slice(0, 7)}-01`
    const d = new Date(`${pStart}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0)
    pEnd = d.toISOString().slice(0, 10)
    label = new Date(`${pStart}T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  } else {
    pStart = bucket(asOf, 'week'); pEnd = addDays(pStart, 6); label = `Week of ${pStart}`
  }
  if (t.start > pStart) pStart = t.start
  if (t.end && t.end < pEnd) pEnd = t.end
  if (asOf < pStart) return null
  const through = asOf < pEnd ? asOf : pEnd
  const total = daysBetween(pStart, pEnd) + 1
  const elapsed = daysBetween(pStart, through) + 1
  const acc = zero()
  aggregate(slug, { from: pStart, to: through, campaign: t.campaignId }).forEach((f) => addFact(acc, f))
  const key = metricToFactKey(t.metric)
  const actual = key.startsWith('spend') ? acc[key] * FX_TO_DISPLAY : acc[key]
  const expected = (t.value * elapsed) / total
  const cp = t.campaignId ? campaignById.get(t.campaignId) : undefined
  return { targetId: t.id, campaignId: t.campaignId, campaignName: cp?.name, metric: t.metric, target: t.value, expectedToDate: Math.round(expected), actualToDate: Math.round(actual), pace: expected ? +(actual / expected).toFixed(2) : 0, periodLabel: label }
}
const targetsFor = (slug: string) => targets.filter((t) => !t.campaignId || campaignById.get(t.campaignId)?.workspace === slug)

// ---------- alerts ----------
const acked = new Set<string>()
function alertsFor(slug: string): Alert[] {
  const out: Alert[] = []
  for (const t of targetsFor(slug)) {
    const p = pacingFor(t, slug)
    if (!p || (p.pace >= 0.8 && p.pace <= 1.2)) continue
    const under = p.pace < 0.8
    out.push({
      id: `al_pace_${t.id}`, kind: 'pacing', severity: p.pace < 0.5 ? 'critical' : 'warning',
      title: `${p.campaignName} is ${under ? 'under' : 'over'}-pacing on ${p.metric.replace('_', ' ')}`,
      detail: `At ${Math.round(p.pace * 100)}% of where it should be by now (${p.actualToDate.toLocaleString()} against ${p.expectedToDate.toLocaleString()}) · ${p.periodLabel}`,
      campaignId: t.campaignId, raisedAt: `${DATA_THROUGH}T06:00:00Z`, state: 'raised',
    })
  }
  for (const cp of campaigns.filter((c) => c.workspace === slug && c.status === 'active' && c.stopAfter)) {
    out.push({ id: `al_anom_${cp.id}`, kind: 'anomaly', severity: 'critical', title: `${cp.name} is active but not delivering`, detail: `No impressions since ${addDays(cp.stopAfter!, 1)} while status is active. Check budget, approvals or schedule in Meta.`, campaignId: cp.id, raisedAt: `${addDays(cp.stopAfter!, 2)}T06:00:00Z`, state: 'raised' })
  }
  for (const a of accountsFor(slug).filter((x) => x.state === 'error' || x.state === 'stale')) {
    out.push({ id: `al_data_${a.id}`, kind: 'data', severity: a.state === 'error' ? 'critical' : 'warning', title: a.state === 'error' ? `${a.name}: rows could not be processed` : `${a.name} hasn't synced in over 24 hours`, detail: a.state === 'error' ? `The latest sync fetched rows but none could be normalized (${a.reason}). Numbers for this account stop on ${a.factsUntil}.` : `Last successful sync ${a.lastSuccessAt?.slice(0, 10)}.`, raisedAt: a.lastSuccessAt ?? `${TODAY}T00:00:00Z`, state: 'raised' })
  }
  return out.map((a) => (acked.has(a.id) ? { ...a, state: 'acknowledged' as const } : a))
}

// ---------- insights ----------
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0)
// "flat" when it barely moved, otherwise "up 6%" / "down 6%".
const move = (d: number) => (Math.abs(d) < 0.5 ? 'flat' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(0)}%`)
function insightFor(slug: string, panel: string, qs: Record<string, string>): Insight {
  if (panel === 'atl') fail(424, 'PROVIDER_NOT_CONNECTED', 'ipsos not connected', { provider: 'ipsos' })
  const ws = getWs(slug)
  const m = metricsQuery(slug, { ...qs, metrics: 'spend,impressions,clicks,ctr,conversions,cpa', dimensions: 'campaign' })
  if (!m.rows.length) fail(409, 'DATA_NOT_READY', 'no facts')
  const t = m.totals, p = m.previousTotals
  const dClicks = pct(t.clicks ?? 0, p.clicks ?? 0)
  const dSpend = pct(t.spend ?? 0, p.spend ?? 0)
  const top = m.rows[0]
  const topName = campaignById.get(String(top.campaign))?.name ?? 'Top campaign'
  const alerts = alertsFor(slug)
  const worstAlert = alerts.find((a) => a.severity === 'critical') ?? alerts[0]
  const kpi = ws.primaryKpis[0]
  return {
    panel,
    whatChanged: `Clicks were ${move(dClicks)} and spend was ${move(dSpend)} compared with the last period. ${topName} took the biggest share of spend.`,
    why: worstAlert ? `${worstAlert.title}. ${worstAlert.detail}` : `Delivery was steady across accounts and CTR held at ${(t.ctr ?? 0).toFixed(2)}%.`,
    nextAction: worstAlert?.kind === 'anomaly' ? `Get the stalled campaign delivering again before you move any budget. It still counts toward the ${kpi.replace('_', ' ')} target.`
      : worstAlert?.kind === 'data' ? 'Re-run the failed sync in DataHub so this period is complete before the weekly report goes out.'
        : `Move budget toward ${topName} if its CPA stays below the workspace average.`,
    citedMetrics: ['clicks', 'spend', 'ctr'],
    generatedAt: new Date().toISOString(),
  }
}

// ---------- seo (GA4 + GSC) ----------
function seoFor(slug: string, qs: Record<string, string>) {
  const ga4 = accountsFor(slug).find((a) => a.provider === 'ga4') ?? fail(424, 'PROVIDER_NOT_CONNECTED', 'ga4 not connected', { provider: 'ga4' })
  const gsc = accountsFor(slug).find((a) => a.provider === 'gsc')
  const days = Math.max(1, daysBetween(qs.from, qs.to) + 1)
  const series = Array.from({ length: days }, (_, i) => {
    const date = addDays(qs.from, i)
    const r = (hash(slug + date) % 1000) / 1000
    return { date, sessions: Math.round(5200 + 1400 * Math.sin(i / 6) + r * 900), users: Math.round(3900 + 1000 * Math.sin(i / 6) + r * 600) }
  })
  const totalSessions = series.reduce((s, x) => s + x.sessions, 0)
  return {
    coverage: { dataThrough: DATA_THROUGH, health: worst([ga4.state, ...(gsc ? [gsc.state] : [])]), accounts: [ga4, gsc].filter(Boolean).map((a) => ({ id: a!.id, name: a!.name, provider: a!.provider, state: a!.state, reason: a!.reason, lastSuccessAt: a!.lastSuccessAt })) },
    series,
    channels: [['Organic search', 0.41], ['Paid search', 0.22], ['Direct', 0.17], ['Paid social', 0.12], ['Referral', 0.08]].map(([n, s]) => ({ channel: n as string, sessions: Math.round(totalSessions * (s as number)) })),
    topPages: ['/', '/personal/loans', '/mco-opcash', '/personal/accounts', '/branch-locator', '/business'].map((p, i) => ({ page: p, views: Math.round(totalSessions * (0.32 / (i + 1))), engagement: +(42 + (hash(p) % 30)).toFixed(0) })),
    queries: gsc ? ['co-op bank', 'mco-opcash loan', 'co op bank near me', 'co-op bank paybill', 'how to open co-op account', 'co-op bank swift code', 'mobile loan kenya', 'best bank app kenya'].map((q, i) => ({ query: q, clicks: Math.round(9000 / (i + 1.4)), impressions: Math.round(52000 / (i + 1.1)), position: +(1.2 + i * 1.9).toFixed(1), branded: q.includes('co-op') || q.includes('co op') })) : [],
  }
}

// ---------- jobs ----------
const exportJobs = new Map<string, { created: number; format: ExportJob['format']; slug: string; from: string; to: string }>()
const syncRuns: (SyncRun & { workspace: string; createdAt: number })[] = accounts.filter((a) => a.workspace).flatMap((a, i) =>
  [0, 1, 2].map((k) => {
    const failed = a.state === 'error' && k < 2
    const fetched = 400 + ((hash(a.id + k) % 900))
    return {
      id: `run_${a.id}_${k}`, workspace: a.workspace!, accountId: a.id, accountName: a.name, provider: a.provider,
      startedAt: `${addDays(TODAY, -1 - k)}T0${5 + (i % 4)}:${10 + k}:00Z`,
      status: failed ? 'failed' : a.state === 'partial' ? 'partial' : 'succeeded',
      rowsFetched: a.state === 'no_data' ? 0 : fetched,
      rowsNormalized: failed ? 0 : a.state === 'partial' ? fetched - 37 : a.state === 'no_data' ? 0 : fetched,
      errorCode: failed ? a.reason : a.state === 'partial' ? 'some_rows_failed' : undefined, createdAt: 0,
    } as SyncRun & { workspace: string; createdAt: number }
  }))

function settleJobs() {
  const now = Date.now()
  for (const r of syncRuns) if (r.status === 'running' && now - r.createdAt > 3000) {
    const acc = accounts.find((a) => a.id === r.accountId)!
    if (acc.state === 'error') { r.status = 'failed'; r.rowsFetched = 612; r.rowsNormalized = 0; r.errorCode = acc.reason }
    else { r.status = 'succeeded'; r.rowsFetched = 540; r.rowsNormalized = 540 }
  }
  for (const u of uploads) if (u.status === 'processing' && now - Date.parse(u.uploadedAt) > 3000) { u.status = 'normalized'; u.rowsNormalized = u.rows }
}

// ---------- routes ----------
type Ctx = { params: Record<string, string>; query: Record<string, string>; body: any }
type Handler = (c: Ctx) => unknown
const routes: [string, RegExp, string[], Handler][] = []
const route = (method: string, pattern: string, h: Handler) => {
  const keys: string[] = []
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)' }) + '$')
  routes.push([method, re, keys, h])
}

route('GET', '/me', () => {
  const uid = getMockUserId()
  const u = users.find((x) => x.id === uid)!
  const permissions = resolvePermissions(uid)
  const me: Me = {
    user: { id: u.id, name: u.name, email: u.email, avatarInitials: u.name.split(' ').map((s) => s[0]).join('').slice(0, 2) },
    roles: u.roleIds.map((r) => ({ id: r, name: roles.find((x) => x.id === r)!.name })),
    permissions, workspaces: Object.keys(permissions).filter((k) => k !== '*'),
  }
  return me
})

route('GET', '/workspaces', () => {
  const granted = resolvePermissions(getMockUserId())
  return workspaces.filter((w) => granted[w.slug]).map(toWorkspace)
})
route('POST', '/workspaces', ({ body }) => {
  requirePerm('*', 'workspaces.create')
  const name = String(body?.name ?? '').trim()
  if (!name) fail(422, 'VALIDATION_FAILED', 'name required', { field: 'name' })
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  if (workspaces.some((w) => w.slug === slug)) fail(409, 'CONFLICT', 'slug exists', { field: 'name' })
  const w = { id: `ws_${slug}`, slug, name, legalClient: body.legalClient || name, currency: body.currency || 'USD', language: body.language || 'English', status: 'draft' as const, category: body.category || '—', primaryKpis: body.primaryKpis?.length ? body.primaryKpis : ['impressions'], counts: { briefs: 0, plans: 0, blueprints: 0, tasks: 0 } }
  workspaces.push(w)
  users.forEach((u) => { if (u.roleIds.includes('r_admin')) u.workspaces.push(slug) })
  notificationSettings[slug] = { riskAlerts: false, showAlertsToClients: false, weeklyDigest: false, digestRecipients: [], segments: [] }
  return toWorkspace(w)
})
route('GET', '/workspaces/:slug', ({ params }) => { requirePerm(params.slug, 'nav.home'); return toWorkspace(getWs(params.slug)) })
route('GET', '/workspaces/:slug/health', ({ params }) => { requirePerm(params.slug, 'nav.home'); return coverageFor(params.slug) })
route('GET', '/workspaces/:slug/metrics', ({ params, query }) => { requirePerm(params.slug, 'nav.analytics'); return metricsQuery(params.slug, query) })

route('GET', '/workspaces/:slug/campaigns', ({ params }) => {
  requirePerm(params.slug, 'campaigns.view')
  return campaigns.filter((c) => c.workspace === params.slug).map(({ baseImpr: _b, stopAfter, accountId: _a, workspace: _w, ...c }) =>
    ({ ...c, flags: stopAfter && c.status === 'active' ? ['active_not_delivering'] : [] }) as Campaign)
})
route('GET', '/workspaces/:slug/campaigns/:id', ({ params }) => {
  requirePerm(params.slug, 'campaigns.view')
  const cp = campaigns.find((c) => c.id === params.id && c.workspace === params.slug) ?? fail(404, 'NOT_FOUND', 'campaign')
  const tot = zero()
  aggregate(params.slug, { from: '2000-01-01', to: '2100-01-01', campaign: cp.id }).forEach((f) => addFact(tot, f))
  const fx = FX_TO_DISPLAY
  const groups = cp.objective === 'traffic'
    ? [['Brand · exact', 'Keywords: 24 · Kenya'], ['Brand · phrase', 'Keywords: 41 · Kenya'], ['Competitor', 'Keywords: 18 · Nairobi']]
    : [['Broad 25–50', '25–50 · Kenya · 11 targeting items'], ['Lookalike 1%', '18–44 · Kenya · lookalike'], ['Retargeting 30d', 'Site visitors · 30 days']]
  const gShare = [0.52, 0.31, 0.17]
  const { baseImpr: _b, stopAfter, accountId: _a, workspace: _w, ...base } = cp
  const detail: CampaignDetail = {
    ...base, flags: stopAfter && cp.status === 'active' ? ['active_not_delivering'] : [],
    adGroups: groups.map(([n, aud], i) => ({ id: `${cp.id}-g${i}`, name: n, audience: aud, status: cp.status, spend: tot.spendBilledUsd * fx * gShare[i], impressions: Math.round(tot.impressions * gShare[i]), clicks: Math.round(tot.clicks * gShare[i]), conversions: Math.round(tot.conversions * gShare[i]) })),
    ads: Array.from({ length: 5 }, (_, i) => {
      const s = [0.34, 0.24, 0.18, 0.14, 0.1][i]
      const impr = Math.round(tot.impressions * s), clicks = Math.round(tot.clicks * s * (0.8 + (i % 3) * 0.15))
      return { id: `${cp.id}-ad${i}`, name: `${cp.name.split(' ').slice(0, 2).join(' ')} · ${['Hero', 'Offer', 'Testimonial', 'Recipe', 'How-to'][i]}`, format: (cp.objective === 'video_views' || i === 3 ? 'video' : i === 2 ? 'carousel' : 'image') as 'image' | 'video' | 'carousel', hue: (hash(cp.id) + i * 47) % 360, spend: tot.spendBilledUsd * fx * s, impressions: impr, clicks, ctr: impr ? +((clicks / impr) * 100).toFixed(2) : 0 }
    }),
  }
  return detail
})
route('PATCH', '/workspaces/:slug/campaigns/:id/markup', ({ params, body }) => {
  requirePerm(params.slug, 'campaigns.edit_markup')
  const cp = campaigns.find((c) => c.id === params.id) ?? fail(404, 'NOT_FOUND', 'campaign')
  const v = body?.markupPct
  if (v === null) { cp.markupPct = ORG_MARKUP_PCT; cp.markupOverride = false }
  else { if (typeof v !== 'number' || v < 0 || v > 100) fail(422, 'VALIDATION_FAILED', 'markup', { field: 'markupPct' }); cp.markupPct = v; cp.markupOverride = true }
  return { ok: true }
})

route('GET', '/workspaces/:slug/targets', ({ params, query }) => {
  requirePerm(params.slug, 'campaigns.view')
  return targetsFor(params.slug).filter((t) => !query.campaign || t.campaignId === query.campaign)
})
route('PUT', '/workspaces/:slug/campaigns/:id/targets', ({ params, body }) => {
  requirePerm(params.slug, 'targets.edit')
  const list = (body?.targets ?? []) as Omit<Target, 'id' | 'scope' | 'campaignId'>[]
  list.forEach((t, i) => {
    if (!(t.value > 0)) fail(422, 'VALIDATION_FAILED', 'value', { field: `targets.${i}.value` })
    if (t.period === 'flight' && !t.end) fail(422, 'VALIDATION_FAILED', 'end', { field: `targets.${i}.end` })
  })
  for (let i = targets.length - 1; i >= 0; i--) if (targets[i].campaignId === params.id) targets.splice(i, 1)
  list.forEach((t, i) => targets.push({ ...t, id: `t_${params.id}_${Date.now()}_${i}`, scope: 'campaign', campaignId: params.id }))
  return targetsFor(params.slug).filter((t) => t.campaignId === params.id)
})
route('GET', '/workspaces/:slug/pacing', ({ params }) => {
  requirePerm(params.slug, 'campaigns.view')
  return targetsFor(params.slug).map((t) => pacingFor(t, params.slug)).filter(Boolean)
})
route('GET', '/workspaces/:slug/alerts', ({ params }) => {
  requirePerm(params.slug, 'nav.home')
  const u = users.find((x) => x.id === getMockUserId())!
  const clientOnly = u.roleIds.every((r) => r.startsWith('r_client'))
  if (clientOnly && !notificationSettings[params.slug]?.showAlertsToClients) return []
  return alertsFor(params.slug)
})
route('POST', '/workspaces/:slug/alerts/:id/ack', ({ params }) => { acked.add(params.id); return { ok: true } })

route('GET', '/workspaces/:slug/insights/:panel', async ({ params, query }) => {
  requirePerm(params.slug, 'analytics.insights.view')
  await sleep(900)
  return insightFor(params.slug, params.panel, query)
})
route('GET', '/workspaces/:slug/seo', ({ params, query }) => { requirePerm(params.slug, 'analytics.seo_web.view'); return seoFor(params.slug, query) })
route('GET', '/workspaces/:slug/atl', ({ params }) => { requirePerm(params.slug, 'analytics.atl.view'); return fail(424, 'PROVIDER_NOT_CONNECTED', 'ipsos', { provider: 'ipsos' }) })

route('GET', '/connections', ({ query }) => {
  const slug = query.workspace
  const providers: [ProviderKey, string, Connection['status']][] = [
    ['meta', 'Meta Ads', 'connected'], ['google_ads', 'Google Ads', 'connected'], ['tiktok', 'TikTok Ads', 'connected'],
    ['ga4', 'Google Analytics 4', 'connected'], ['gsc', 'Search Console', 'connected'], ['eskimi', 'Eskimi DSP', 'connected'],
    ['ipsos', 'IPSOS AdWatch (ATL)', 'not_connected'],
  ]
  const list: Connection[] = providers.map(([p, label, status]) => {
    const accs = accounts.filter((a) => a.provider === p && (!slug || a.workspace === slug || a.workspace === null))
    return { provider: p, label, status: accs.some((a) => a.reason === 'normalize_failed') ? 'error' : status, accounts: accs.map((a) => ({ id: a.id, name: a.name, workspace: a.workspace, state: a.state, reason: a.reason })), lastSyncAt: accs[0]?.lastSuccessAt }
  })
  return [...list, { provider: 'upload', label: 'Snapchat Ads', status: 'coming_soon', accounts: [] } as Connection, { provider: 'upload', label: 'DV360', status: 'coming_soon', accounts: [] } as Connection]
})
route('POST', '/provider-accounts/:id/assign', ({ params, body }) => {
  requirePerm('*', 'admin.assign_accounts')
  const a = accounts.find((x) => x.id === params.id) ?? fail(404, 'NOT_FOUND', 'account')
  a.workspace = body.workspace
  a.state = 'no_data'; a.reason = 'awaiting_first_sync'
  return { ok: true }
})
route('POST', '/connections/:provider/reconnect', ({ params }) => {
  requirePerm('*', 'admin.connections')
  return { ok: true, provider: params.provider, redirect: null }
})

route('GET', '/workspaces/:slug/sync-runs', ({ params }) => { requirePerm(params.slug, 'datahub.view'); settleJobs(); return syncRuns.filter((r) => r.workspace === params.slug).sort((a, b) => b.startedAt.localeCompare(a.startedAt)) })
route('POST', '/workspaces/:slug/sync-runs', ({ params, body }) => {
  requirePerm(params.slug, 'datahub.retry_sync')
  const a = accounts.find((x) => x.id === body.accountId && x.workspace === params.slug) ?? fail(404, 'NOT_FOUND', 'account')
  const r = { id: `run_${Date.now()}`, workspace: params.slug, accountId: a.id, accountName: a.name, provider: a.provider, startedAt: new Date().toISOString(), status: 'running' as const, rowsFetched: 0, rowsNormalized: 0, createdAt: Date.now() }
  syncRuns.push(r)
  return r
})
route('GET', '/workspaces/:slug/uploads', ({ params }) => { requirePerm(params.slug, 'datahub.view'); settleJobs(); return uploads.filter((u) => u.workspace === params.slug) })
route('POST', '/workspaces/:slug/uploads', ({ params, body }) => {
  requirePerm(params.slug, 'datahub.upload')
  const name = String(body?.fileName ?? '')
  if (!/\.(xlsx|csv)$/i.test(name)) fail(422, 'VALIDATION_FAILED', 'type', { field: 'file' })
  const u = { id: `up_${Date.now()}`, workspace: params.slug, fileName: name, uploadedAt: new Date().toISOString(), uploadedBy: users.find((x) => x.id === getMockUserId())!.name, status: 'processing' as const, rows: Number(body.rows) || 50, rowsNormalized: 0 }
  uploads.unshift(u)
  return u
})

route('GET', '/workspaces/:slug/reports', ({ params }) => { requirePerm(params.slug, 'reports.view'); return reportPacks(params.slug) })
route('POST', '/workspaces/:slug/exports', ({ params, body }) => {
  requirePerm(params.slug, 'reports.export')
  const id = `exp_${Date.now()}`
  exportJobs.set(id, { created: Date.now(), format: body.format ?? 'csv', slug: params.slug, from: body.from, to: body.to })
  return { id, status: 'queued', format: body.format ?? 'csv' } satisfies ExportJob
})
route('GET', '/exports/:id', ({ params }) => {
  const j = exportJobs.get(params.id) ?? fail(404, 'NOT_FOUND', 'export')
  const age = Date.now() - j.created
  if (age < 1200) return { id: params.id, status: 'queued', format: j.format }
  if (age < 2600) return { id: params.id, status: 'running', format: j.format }
  const m = metricsQuery(j.slug, { from: j.from, to: j.to, metrics: 'spend,impressions,clicks,ctr,conversions,cpa', dimensions: 'campaign' })
  const header = 'campaign,platform,spend_kes,impressions,clicks,ctr_pct,conversions,cpa_kes'
  const lines = m.rows.map((r) => { const cp = campaignById.get(String(r.campaign))!; return [JSON.stringify(cp.name), cp.provider, r.spend, r.impressions, r.clicks, r.ctr, r.conversions, r.cpa].join(',') })
  const csv = [`# coverage: ${m.coverage.health}, data through ${m.coverage.dataThrough}`, header, ...lines].join('\n')
  return { id: params.id, status: 'ready', format: j.format, url: `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}` }
})

route('GET', '/roles', () => { requirePerm('*', 'admin.roles'); return roles.map((r) => ({ ...r, userCount: users.filter((u) => u.roleIds.includes(r.id)).length })) })
route('GET', '/permissions', () => ALL_PERMISSIONS)
route('POST', '/roles', ({ body }) => {
  requirePerm('*', 'admin.roles')
  const name = String(body?.name ?? '').trim()
  if (!name) fail(422, 'VALIDATION_FAILED', 'name', { field: 'name' })
  if (roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) fail(409, 'CONFLICT', 'role name exists', { field: 'name' })
  const r = { id: `r_${Date.now()}`, name, protected: false, permissions: [], userCount: 0 }
  roles.push(r)
  return r
})
route('PATCH', '/roles/:id', ({ params, body }) => {
  requirePerm('*', 'admin.roles')
  const r = roles.find((x) => x.id === params.id) ?? fail(404, 'NOT_FOUND', 'role')
  if (r.protected) fail(403, 'FORBIDDEN', 'protected role')
  if (body.name !== undefined) {
    const name = String(body.name).trim()
    if (roles.some((x) => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) fail(409, 'CONFLICT', 'role name exists', { field: 'name' })
    r.name = name
  }
  if (body.permissions) r.permissions = body.permissions.filter((p: PermissionKey) => ALL_PERMISSIONS.includes(p))
  return r
})
route('GET', '/users', () => { requirePerm('*', 'admin.users'); return users })
route('PATCH', '/users/:id', ({ params, body }) => {
  requirePerm('*', 'admin.users')
  const u = users.find((x) => x.id === params.id) ?? fail(404, 'NOT_FOUND', 'user')
  if (body.roleIds) { if (!body.roleIds.length) fail(422, 'VALIDATION_FAILED', 'at least one role', { field: 'roleIds' }); u.roleIds = body.roleIds }
  if (body.workspaces) u.workspaces = body.workspaces
  if (body.clientLimits) u.clientLimits = body.clientLimits
  return u
})
route('GET', '/invitations', () => { requirePerm('*', 'admin.invitations'); return [...invitations].sort((a, b) => b.sentAt.localeCompare(a.sentAt)) })
route('POST', '/invitations', ({ body }) => {
  requirePerm('*', 'admin.invitations')
  const email = String(body?.email ?? '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(422, 'VALIDATION_FAILED', 'email', { field: 'email' })
  if (users.some((u) => u.email === email) || invitations.some((i) => i.email === email && i.status === 'pending')) fail(409, 'CONFLICT', 'already invited', { field: 'email' })
  const now = new Date()
  const inv = { id: `inv_${Date.now()}`, email, roleId: body.roleId, workspaces: body.workspaces ?? [], status: 'pending' as const, sentAt: now.toISOString(), expiresAt: new Date(now.getTime() + 7 * 864e5).toISOString() }
  invitations.push(inv)
  return inv
})
route('POST', '/invitations/:id/:action', ({ params }) => {
  requirePerm('*', 'admin.invitations')
  const inv = invitations.find((i) => i.id === params.id) ?? fail(404, 'NOT_FOUND', 'invitation')
  if (params.action === 'revoke') inv.status = 'revoked'
  if (params.action === 'resend') { inv.status = 'pending'; inv.sentAt = new Date().toISOString(); inv.expiresAt = new Date(Date.now() + 7 * 864e5).toISOString() }
  return inv
})
route('GET', '/workspaces/:slug/notification-settings', ({ params }) => { requirePerm('*', 'admin.notifications'); return notificationSettings[params.slug] })
route('PUT', '/workspaces/:slug/notification-settings', ({ params, body }) => {
  requirePerm('*', 'admin.notifications')
  const bad = (body.digestRecipients ?? []).find((e: string) => !e.endsWith('@admind.com'))
  if (bad) fail(422, 'VALIDATION_FAILED', 'digest recipients must be @admind.com', { field: 'digestRecipients', value: bad })
  notificationSettings[params.slug] = body
  return body
})
route('GET', '/billing', () => { requirePerm('*', 'billing.view'); return { plan: 'Agency', seats: 25, used: users.length, renewsOn: '2027-01-01' } })

// ---------- monitoring rules + saved reports (persisted to localStorage so the demo survives reloads) ----------
const LS = { rules: 'admind.mock.rules', reports: 'admind.mock.reports' }
const load = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback } }
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }
type StoredRule = AlertRuleInput & { id: string; workspace: string; createdAt: string }
const seedRules: StoredRule[] = [
  { id: 'rule_seed_1', workspace: 'blueband', name: 'Weekly spend guardrail', entity: 'workspace', conditions: [{ metric: 'spend', op: 'above', value: 3000, count: 'absolute' }], schedule: 'daily', notify: 'once_per_day', recipients: ['antony@admind.com'], createdAt: '2026-11-02T08:00:00Z' },
  { id: 'rule_seed_2', workspace: 'blueband', name: 'CTR drop on Meta', entity: 'platform', entityId: 'meta', conditions: [{ metric: 'ctr', op: 'below', value: -10, count: 'pct_change' }], schedule: 'continuously', notify: 'instantly', recipients: ['lavine@admind.com'], createdAt: '2026-11-10T08:00:00Z' },
  { id: 'rule_seed_3', workspace: 'co-op-bank', name: 'Leads below plan', entity: 'workspace', conditions: [{ metric: 'leads', op: 'below', value: 1500, count: 'absolute' }], schedule: 'daily', notify: 'once_per_day', recipients: ['antony@admind.com'], createdAt: '2026-11-12T08:00:00Z' },
]
let rules: StoredRule[] = load(LS.rules, seedRules)
let savedReports: (SavedReport & { workspace: string })[] = load(LS.reports, [])

function evalRule(slug: string, r: StoredRule): AlertRule {
  const to = DATA_THROUGH, from = addDays(DATA_THROUGH, -6)
  const q: Record<string, string> = { from, to, metrics: [...new Set(r.conditions.map((c) => c.metric).concat('impressions'))].join(','), dimensions: 'date' }
  if (r.entity === 'campaign' && r.entityId) q.campaign = r.entityId
  if (r.entity === 'platform' && r.entityId) q.platform = r.entityId
  const m = metricsQuery(slug, q)
  const first = r.conditions[0]
  const test = (c: RuleCondition) => {
    const cur = m.totals[c.metric], prev = m.previousTotals[c.metric]
    if (cur === undefined) return { hit: false, cur, prev }
    const v = c.count === 'pct_change' ? (prev ? ((cur - prev) / prev) * 100 : 0) : cur
    return { hit: c.op === 'above' ? v > c.value : v < c.value, cur, prev }
  }
  const results = r.conditions.map(test)
  const matched = results.findIndex((x) => x.hit)
  const noData = !m.totals.impressions
  const { workspace: _w, ...rest } = r
  return {
    ...rest,
    status: { state: noData ? 'no_data' : matched >= 0 ? 'triggered' : 'ok', current: results[0].cur, previous: results[0].prev, matched: matched >= 0 ? matched : undefined, window: `${from}..${to}` },
    series: m.rows.map((row) => row[first.metric] ?? 0),
  }
}
const validateRule = (b: AlertRuleInput) => {
  if (!b?.name?.trim()) fail(422, 'VALIDATION_FAILED', 'name is required', { field: 'name' })
  if (!b.conditions?.length) fail(422, 'VALIDATION_FAILED', 'add at least one condition', { field: 'conditions' })
  if (b.conditions.some((c) => !Number.isFinite(c.value))) fail(422, 'VALIDATION_FAILED', 'every condition needs a number', { field: 'conditions' })
  if ((b.entity === 'campaign' || b.entity === 'platform') && !b.entityId) fail(422, 'VALIDATION_FAILED', `pick a ${b.entity}`, { field: 'entityId' })
  const bad = (b.recipients ?? []).find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
  if (bad) fail(422, 'VALIDATION_FAILED', `${bad} is not an email address`, { field: 'recipients' })
}
route('GET', '/workspaces/:slug/alert-rules', ({ params }) => {
  requirePerm(params.slug, 'nav.analytics')
  return rules.filter((r) => r.workspace === params.slug).map((r) => evalRule(params.slug, r))
})
route('POST', '/workspaces/:slug/alert-rules', ({ params, body }) => {
  requirePerm(params.slug, 'nav.analytics')
  const b = body as AlertRuleInput
  validateRule(b)
  if (rules.some((r) => r.workspace === params.slug && r.name.trim().toLowerCase() === b.name.trim().toLowerCase())) fail(409, 'CONFLICT', 'an alert with this name already exists', { field: 'name' })
  const r: StoredRule = { ...b, name: b.name.trim(), id: `rule_${Date.now()}`, workspace: params.slug, createdAt: new Date().toISOString() }
  rules = [r, ...rules]; save(LS.rules, rules)
  return evalRule(params.slug, r)
})
route('DELETE', '/workspaces/:slug/alert-rules/:id', ({ params }) => {
  requirePerm(params.slug, 'nav.analytics')
  rules = rules.filter((r) => r.id !== params.id); save(LS.rules, rules)
  return { ok: true }
})
route('GET', '/workspaces/:slug/saved-reports', ({ params }) => {
  requirePerm(params.slug, 'reports.view')
  return savedReports.filter((r) => r.workspace === params.slug).map(({ workspace: _w, ...r }) => r)
})
route('POST', '/workspaces/:slug/saved-reports', ({ params, body }) => {
  requirePerm(params.slug, 'reports.view')
  const b = body as SavedReportInput
  if (!b?.name?.trim()) fail(422, 'VALIDATION_FAILED', 'give the report a name', { field: 'name' })
  if (!b.metrics?.length) fail(422, 'VALIDATION_FAILED', 'pick at least one metric', { field: 'metrics' })
  const me = users.find((u) => u.id === getMockUserId())
  const r = { ...b, name: b.name.trim(), id: `rep_${Date.now()}`, createdAt: new Date().toISOString(), createdBy: me?.name ?? 'You', workspace: params.slug }
  savedReports = [r, ...savedReports]; save(LS.reports, savedReports)
  const { workspace: _w, ...out } = r
  return out
})
route('DELETE', '/workspaces/:slug/saved-reports/:id', ({ params }) => {
  requirePerm(params.slug, 'reports.view')
  savedReports = savedReports.filter((r) => r.id !== params.id); save(LS.reports, savedReports)
  return { ok: true }
})

// ---------- transport ----------
export const mockTransport: Transport = async (method, path, query, body) => {
  await sleep(150 + Math.random() * 300)
  const q: Record<string, string> = {}
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') q[k] = Array.isArray(v) ? v.join(',') : String(v)
  const requestId = `req_${(reqSeq++).toString(36)}`
  for (const [m, re, keys, h] of routes) {
    if (m !== method) continue
    const match = re.exec(path)
    if (!match) continue
    const params = Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]))
    try {
      const out = await h({ params, query: q, body: body ? JSON.parse(JSON.stringify(body)) : undefined })
      return { status: 200, body: out }
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: { code: e.code, message: e.message, requestId, details: e.details } } }
      console.error('[mock]', e)
      return { status: 500, body: { error: { code: 'INTERNAL', message: String(e), requestId } } }
    }
  }
  return { status: 404, body: { error: { code: 'NOT_FOUND', message: `no route ${method} ${path}`, requestId } } }
}

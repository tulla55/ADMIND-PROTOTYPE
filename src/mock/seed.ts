// Deterministic seed data for the mock backend. Shapes follow the target system design:
// accounts carry explicit health states, facts are campaign-day grain in source currency (USD),
// and billed cost / KES are derived at query time from dated FX + markups.
import type {
  Campaign, HealthState, Invitation, NotificationSettings, Objective, PermissionKey, ProviderKey,
  ReportPack, Role, Target, Upload, User, Workspace,
} from '@/api/types'

export const TODAY = '2026-11-27'
export const DATA_THROUGH = '2026-11-25'
export const FACTS_FROM = '2026-05-01'
export const FX_USD_KES = 129.4
export const ORG_MARKUP_PCT = 15

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5)

// ---------- Workspaces ----------
const ws = (
  slug: string, name: string, category: string, status: Workspace['status'], primaryKpis: Workspace['primaryKpis'],
  counts: Workspace['counts'] = { briefs: 0, plans: 0, blueprints: 0, tasks: 0 },
): Omit<Workspace, 'health' | 'dataThrough' | 'connectedSources'> => ({
  id: `ws_${slug}`, slug, name, legalClient: `${name} Ltd`, currency: 'KES', language: 'English',
  status, category, primaryKpis, counts,
})

export const workspaces = [
  ws('blueband', 'Blueband', 'FMCG · Spreads', 'active', ['leads', 'impressions', 'video_views'], { briefs: 2, plans: 1, blueprints: 1, tasks: 6 }),
  ws('co-op-bank', 'Co-op Bank', 'Banking', 'active', ['installs', 'clicks', 'impressions']),
  ws('naivas', 'Naivas Limited', 'Retail', 'active', ['conversions', 'clicks', 'spend']),
  ws('axis', 'Axis', 'Personal care', 'draft', ['impressions']),
  ws('bank-of-africa', 'Bank of Africa', 'Banking', 'draft', ['leads']),
  ws('belva', 'Belva', 'Agency', 'draft', ['impressions']),
  ws('britam', 'Britam', 'Insurance', 'draft', ['leads']),
  ws('liberty', 'Liberty Insurance', 'Insurance', 'draft', ['leads']),
  ws('mozilla', 'Mozilla', 'Technology', 'draft', ['installs']),
  ws('mrm', 'MRM', 'Agency', 'draft', ['impressions']),
]

// ---------- Accounts ----------
export interface Account {
  id: string
  workspace: string | null
  provider: ProviderKey
  name: string
  state: HealthState
  reason?: string
  lastSuccessAt?: string
  /** facts stop after this date (simulates a broken pipeline) */
  factsUntil?: string
}

export const accounts: Account[] = [
  { id: 'acc_bb_meta', workspace: 'blueband', provider: 'meta', name: 'Meta · Blueband KE', state: 'ok', lastSuccessAt: '2026-11-26T05:10:00Z' },
  { id: 'acc_bb_google', workspace: 'blueband', provider: 'google_ads', name: 'Google Ads · Blueband', state: 'error', reason: 'normalize_failed', lastSuccessAt: '2026-11-10T05:12:00Z', factsUntil: '2026-11-10' },
  { id: 'acc_bb_tiktok', workspace: 'blueband', provider: 'tiktok', name: 'TikTok · Blueband', state: 'no_data', reason: 'provider_reported_no_delivery', lastSuccessAt: '2026-11-26T05:20:00Z' },
  { id: 'acc_co_meta', workspace: 'co-op-bank', provider: 'meta', name: 'Meta · Co-op Bank', state: 'ok', lastSuccessAt: '2026-11-26T05:08:00Z' },
  { id: 'acc_co_google', workspace: 'co-op-bank', provider: 'google_ads', name: 'Google Ads · Co-op Bank', state: 'ok', lastSuccessAt: '2026-11-26T05:15:00Z' },
  { id: 'acc_co_ga4', workspace: 'co-op-bank', provider: 'ga4', name: 'GA4 · co-opbank.co.ke', state: 'ok', lastSuccessAt: '2026-11-26T04:55:00Z' },
  { id: 'acc_co_gsc', workspace: 'co-op-bank', provider: 'gsc', name: 'Search Console · co-opbank.co.ke', state: 'stale', reason: 'last_success_over_24h', lastSuccessAt: '2026-11-24T03:00:00Z' },
  { id: 'acc_nv_meta', workspace: 'naivas', provider: 'meta', name: 'Meta · Naivas', state: 'ok', lastSuccessAt: '2026-11-26T05:02:00Z' },
  { id: 'acc_nv_google', workspace: 'naivas', provider: 'google_ads', name: 'Google Ads · Naivas', state: 'partial', reason: 'some_rows_failed', lastSuccessAt: '2026-11-26T05:30:00Z' },
  { id: 'acc_unassigned_eskimi', workspace: null, provider: 'eskimi', name: 'Eskimi · Belva DSP', state: 'no_data', reason: 'not_assigned' },
]

// ---------- Campaigns ----------
interface CampaignSeed extends Campaign { accountId: string; workspace: string; baseImpr: number; stopAfter?: string }

const c = (
  id: string, workspace: string, accountId: string, name: string, objective: Objective,
  status: Campaign['status'], start: string, end: string | null, baseImpr: number, extra: Partial<CampaignSeed> = {},
): CampaignSeed => {
  const acc = accounts.find((a) => a.id === accountId)!
  return {
    id, workspace, accountId, name, objective, status, start, end, baseImpr,
    provider: acc.provider, accountName: acc.name, markupPct: ORG_MARKUP_PCT, markupOverride: false, flags: [],
    ...extra,
  }
}

export const campaigns: CampaignSeed[] = [
  c('bb-1', 'blueband', 'acc_bb_meta', 'Blueband Breakfast Leads', 'leads', 'active', '2026-08-01', '2026-12-31', 52000),
  c('bb-2', 'blueband', 'acc_bb_meta', 'Blueband Recipes Video', 'video_views', 'active', '2026-09-01', null, 88000),
  c('bb-3', 'blueband', 'acc_bb_meta', 'Back-to-School Awareness', 'awareness', 'ended', '2026-06-01', '2026-07-31', 140000),
  c('bb-4', 'blueband', 'acc_bb_google', 'Blueband Search · Brand', 'traffic', 'active', '2026-05-01', null, 9000),
  c('bb-5', 'blueband', 'acc_bb_meta', 'Blueband October Promo', 'leads', 'active', '2026-09-15', null, 40000, { stopAfter: '2026-10-18' }),
  c('co-1', 'co-op-bank', 'acc_co_google', 'Co-op App Installs · Android', 'installs', 'active', '2026-06-01', null, 61000, { markupPct: 10, markupOverride: true }),
  c('co-2', 'co-op-bank', 'acc_co_meta', 'Co-op App Installs · iOS', 'installs', 'active', '2026-07-01', null, 47000),
  c('co-3', 'co-op-bank', 'acc_co_meta', 'Kwa Jirani Awareness', 'awareness', 'active', '2026-09-01', '2026-12-15', 160000),
  c('co-4', 'co-op-bank', 'acc_co_google', 'Co-op Search · Generic', 'traffic', 'active', '2026-05-01', null, 14000),
  c('co-5', 'co-op-bank', 'acc_co_meta', 'MCo-opCash Video', 'video_views', 'paused', '2026-08-01', '2026-10-31', 70000),
  c('nv-1', 'naivas', 'acc_nv_meta', 'Naivas Black Friday', 'conversions', 'active', '2026-11-01', '2026-11-30', 120000),
  c('nv-2', 'naivas', 'acc_nv_google', 'Naivas Always-on Search', 'traffic', 'active', '2026-05-01', null, 18000),
  c('nv-3', 'naivas', 'acc_nv_meta', 'Naivas Fresh Produce', 'awareness', 'ended', '2026-07-01', '2026-09-30', 95000),
]

// ---------- Facts (campaign-day, USD) ----------
export interface Fact {
  date: string
  workspace: string
  accountId: string
  campaignId: string
  provider: ProviderKey
  impressions: number
  clicks: number
  spendUsd: number
  conversions: number
  videoViews: number
}

const CTR: Record<Objective, number> = { leads: 0.011, installs: 0.014, traffic: 0.045, awareness: 0.004, video_views: 0.006, conversions: 0.016 }
const CVR: Record<Objective, number> = { leads: 0.06, installs: 0.11, traffic: 0.01, awareness: 0, video_views: 0, conversions: 0.035 }
const CPM: Partial<Record<ProviderKey, number>> = { meta: 1.6, google_ads: 4.2, tiktok: 1.2 }

function genFacts(): Fact[] {
  const out: Fact[] = []
  for (const cp of campaigns) {
    const acc = accounts.find((a) => a.id === cp.accountId)!
    const rnd = mulberry32(hash(cp.id))
    const start = cp.start > FACTS_FROM ? cp.start : FACTS_FROM
    let end = DATA_THROUGH
    if (cp.end && cp.end < end) end = cp.end
    if (acc.factsUntil && acc.factsUntil < end) end = acc.factsUntil
    const n = daysBetween(start, end)
    for (let i = 0; i <= n; i++) {
      const date = addDays(start, i)
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay()
      const weekday = dow === 0 || dow === 6 ? 0.82 : 1.06
      const trend = 1 + 0.25 * Math.sin(i / 23)
      const noise = 0.8 + rnd() * 0.4
      const paused = cp.status === 'paused' && date > '2026-10-20'
      const stopped = cp.stopAfter && date > cp.stopAfter
      const impressions = paused || stopped ? 0 : Math.round(cp.baseImpr * weekday * trend * noise)
      const clicks = Math.round(impressions * CTR[cp.objective] * (0.85 + rnd() * 0.3))
      const spendUsd = +((impressions / 1000) * (CPM[cp.provider] ?? 2) * (0.9 + rnd() * 0.2)).toFixed(2)
      const conversions = Math.round(clicks * CVR[cp.objective] * (0.8 + rnd() * 0.4))
      const videoViews = cp.objective === 'video_views' ? Math.round(impressions * (0.26 + rnd() * 0.08)) : Math.round(impressions * 0.02)
      out.push({ date, workspace: cp.workspace, accountId: cp.accountId, campaignId: cp.id, provider: cp.provider, impressions, clicks, spendUsd, conversions, videoViews })
    }
  }
  return out
}
export const facts = genFacts()

// ---------- Targets ----------
export const targets: Target[] = [
  { id: 't1', scope: 'campaign', campaignId: 'bb-1', metric: 'leads', value: 1700, period: 'month', start: '2026-08-01', end: null },
  { id: 't2', scope: 'campaign', campaignId: 'bb-5', metric: 'leads', value: 2600, period: 'flight', start: '2026-09-15', end: '2026-11-30' },
  { id: 't3', scope: 'campaign', campaignId: 'co-1', metric: 'installs', value: 26000, period: 'month', start: '2026-06-01', end: null },
  { id: 't4', scope: 'campaign', campaignId: 'co-2', metric: 'installs', value: 13000, period: 'month', start: '2026-07-01', end: null },
  { id: 't5', scope: 'campaign', campaignId: 'co-3', metric: 'impressions', value: 17000000, period: 'flight', start: '2026-09-01', end: '2026-12-15' },
  { id: 't6', scope: 'campaign', campaignId: 'nv-1', metric: 'conversions', value: 3600, period: 'flight', start: '2026-11-01', end: '2026-11-30' },
  { id: 't7', scope: 'campaign', campaignId: 'bb-2', metric: 'video_views', value: 800000, period: 'month', start: '2026-09-01', end: null },
]

// ---------- Uploads ----------
export const uploads: (Upload & { workspace: string })[] = [
  { id: 'up1', workspace: 'co-op-bank', fileName: 'Co-op_App_Campaign_Oct.xlsx', uploadedAt: '2026-11-03T09:12:00Z', uploadedBy: 'Lavine Okech', status: 'failed', rows: 31, rowsNormalized: 0, errorCode: 'unmapped_columns' },
  { id: 'up2', workspace: 'co-op-bank', fileName: 'Kwa_Jirani_Radio_Plan.xlsx', uploadedAt: '2026-11-05T11:40:00Z', uploadedBy: 'Lavine Okech', status: 'failed', rows: 25, rowsNormalized: 0, errorCode: 'no_date_column' },
  { id: 'up3', workspace: 'blueband', fileName: 'Blueband_OOH_Sept.csv', uploadedAt: '2026-10-02T08:00:00Z', uploadedBy: 'Antony', status: 'normalized', rows: 120, rowsNormalized: 120 },
]

// ---------- Access ----------
const ALL: PermissionKey[] = [
  'nav.home', 'nav.campaigns', 'nav.analytics', 'nav.reports', 'nav.datahub', 'nav.settings',
  'workspaces.create', 'workspaces.manage', 'campaigns.view', 'campaigns.edit_markup', 'targets.edit',
  'analytics.executive.view', 'analytics.paid_media.view', 'analytics.digital.view', 'analytics.seo_web.view',
  'analytics.atl.view', 'analytics.campaigns.view', 'analytics.portfolio.view', 'analytics.insights.view',
  'reports.view', 'reports.export', 'datahub.view', 'datahub.upload', 'datahub.retry_sync',
  'admin.connections', 'admin.assign_accounts', 'admin.roles', 'admin.users', 'admin.workspace_access',
  'admin.invitations', 'admin.notifications', 'billing.view', 'cost.billed.view',
]
export const ALL_PERMISSIONS = ALL

const ANALYTICS: PermissionKey[] = ['analytics.executive.view', 'analytics.paid_media.view', 'analytics.digital.view', 'analytics.seo_web.view', 'analytics.atl.view', 'analytics.campaigns.view', 'analytics.insights.view']
const CLIENT_VIEW: PermissionKey[] = ['nav.home', 'nav.analytics', 'nav.reports', 'campaigns.view', 'analytics.executive.view', 'analytics.campaigns.view', 'analytics.insights.view', 'reports.view']

export const roles: Role[] = [
  { id: 'r_super', name: 'Super Administrator', protected: true, permissions: ALL, userCount: 1 },
  { id: 'r_admin', name: 'Admin', protected: false, permissions: ALL.filter((p) => p !== 'billing.view'), userCount: 2 },
  { id: 'r_mm', name: 'Media Manager', protected: false, permissions: ['nav.home', 'nav.campaigns', 'nav.analytics', 'nav.reports', 'nav.datahub', 'campaigns.view', 'campaigns.edit_markup', 'targets.edit', ...ANALYTICS, 'reports.view', 'reports.export', 'datahub.view', 'datahub.upload', 'datahub.retry_sync', 'cost.billed.view'], userCount: 3 },
  { id: 'r_adops', name: 'Media Adops', protected: false, permissions: ['nav.home', 'nav.campaigns', 'nav.analytics', 'nav.datahub', 'campaigns.view', 'targets.edit', 'analytics.paid_media.view', 'analytics.campaigns.view', 'analytics.digital.view', 'datahub.view', 'datahub.upload', 'datahub.retry_sync'], userCount: 2 },
  { id: 'r_client_admin', name: 'Client Admin', protected: false, permissions: [...CLIENT_VIEW, 'analytics.paid_media.view', 'analytics.digital.view', 'analytics.seo_web.view', 'reports.export'], userCount: 1 },
  { id: 'r_client_viewer', name: 'Client Viewer', protected: false, permissions: CLIENT_VIEW, userCount: 2 },
  { id: 'r_viewer', name: 'Viewer', protected: false, permissions: ['nav.home', 'nav.analytics', 'campaigns.view', ...ANALYTICS.filter((p) => p !== 'analytics.insights.view')], userCount: 1 },
  { id: 'r_partner', name: 'MediaPal Partner', protected: false, permissions: ['nav.home', 'nav.datahub', 'datahub.view', 'admin.connections'], userCount: 1 },
]

export const users: User[] = [
  { id: 'u_antony', name: 'Antony T.', email: 'antony@belvadigital.com', roleIds: ['r_admin'], workspaces: workspaces.map((w) => w.slug), clientLimits: {}, lastActiveAt: '2026-11-27T05:00:00Z' },
  { id: 'u_lavine', name: 'Lavine Okech', email: 'lavine@mediapal.net', roleIds: ['r_partner', 'r_mm'], workspaces: ['blueband', 'co-op-bank'], clientLimits: {}, lastActiveAt: '2026-11-26T14:20:00Z' },
  { id: 'u_grace', name: 'Grace Wanjiru', email: 'grace@naivas.co.ke', roleIds: ['r_client_viewer'], workspaces: ['naivas'], clientLimits: { naivas: { exports: false, insights: true } }, lastActiveAt: '2026-11-25T08:10:00Z' },
  { id: 'u_peter', name: 'Peter Mwangi', email: 'peter@belvadigital.com', roleIds: ['r_adops'], workspaces: ['blueband', 'naivas'], clientLimits: {}, lastActiveAt: '2026-11-26T10:00:00Z' },
  { id: 'u_super', name: 'Ops Owner', email: 'ops@belvadigital.com', roleIds: ['r_super'], workspaces: [], clientLimits: {} },
]

export const PERSONAS = [
  { userId: 'u_antony', label: 'Antony — Admin' },
  { userId: 'u_lavine', label: 'Lavine — Media Manager + Partner' },
  { userId: 'u_peter', label: 'Peter — Media Adops' },
  { userId: 'u_grace', label: 'Grace — Client Viewer (Naivas)' },
]

export const invitations: Invitation[] = [
  { id: 'inv1', email: 'marketing@naivas.co.ke', roleId: 'r_client_admin', workspaces: ['naivas'], status: 'pending', sentAt: '2026-11-24T09:00:00Z', expiresAt: '2026-12-01T09:00:00Z' },
  { id: 'inv2', email: 'dennis@belvadigital.com', roleId: 'r_mm', workspaces: ['blueband', 'co-op-bank'], status: 'accepted', sentAt: '2026-11-10T09:00:00Z', expiresAt: '2026-11-17T09:00:00Z' },
  { id: 'inv3', email: 'old.contact@britam.com', roleId: 'r_client_viewer', workspaces: ['britam'], status: 'revoked', sentAt: '2026-10-20T09:00:00Z', expiresAt: '2026-10-27T09:00:00Z' },
]

export const notificationSettings: Record<string, NotificationSettings> = Object.fromEntries(
  workspaces.map((w) => [w.slug, { riskAlerts: w.status === 'active', showAlertsToClients: false, weeklyDigest: w.status === 'active', digestRecipients: ['antony@belvadigital.com'], segments: [] }]),
)

export const reportPacks = (slug: string): ReportPack[] => {
  const active = workspaces.find((w) => w.slug === slug)?.status === 'active'
  return [
    { id: `${slug}-weekly`, type: 'weekly', name: 'Weekly summary', trigger: 'scheduled', schedule: 'Mondays 09:00 EAT', lastRunAt: active ? '2026-11-24T06:00:00Z' : undefined, lastStatus: active ? 'ready' : undefined },
    { id: `${slug}-monthly`, type: 'monthly', name: 'Monthly insights', trigger: 'scheduled', schedule: '1st of month 09:00 EAT', lastRunAt: active ? '2026-11-01T06:00:00Z' : undefined, lastStatus: active ? 'ready' : undefined },
    { id: `${slug}-qbr`, type: 'qbr', name: 'QBR export', trigger: 'on_demand' },
  ]
}

// API contract types. In production these are generated from the NestJS OpenAPI spec
// (openapi-typescript). Kept hand-written here so the mock and the UI share one contract.

export type ProviderKey = 'meta' | 'google_ads' | 'tiktok' | 'ga4' | 'gsc' | 'eskimi' | 'ipsos' | 'upload'
export type HealthState = 'ok' | 'partial' | 'no_data' | 'stale' | 'error'
export type CostMode = 'billed' | 'media' | 'both'
export type Objective = 'leads' | 'installs' | 'traffic' | 'awareness' | 'video_views' | 'conversions'
export type MetricKey =
  | 'spend' | 'spend_media' | 'spend_billed' | 'impressions' | 'clicks' | 'ctr' | 'cpc' | 'cpm'
  | 'conversions' | 'cpa' | 'installs' | 'leads' | 'video_views' | 'vtr'
export type Dimension = 'date' | 'platform' | 'campaign' | 'account' | 'age' | 'city' | 'placement'
export type Grain = 'day' | 'week' | 'month'

export type PermissionKey =
  | 'nav.home' | 'nav.campaigns' | 'nav.analytics' | 'nav.reports' | 'nav.datahub' | 'nav.settings'
  | 'workspaces.create' | 'workspaces.manage'
  | 'campaigns.view' | 'campaigns.edit_markup'
  | 'targets.edit'
  | 'analytics.executive.view' | 'analytics.paid_media.view' | 'analytics.digital.view'
  | 'analytics.seo_web.view' | 'analytics.atl.view' | 'analytics.campaigns.view'
  | 'analytics.portfolio.view' | 'analytics.insights.view'
  | 'reports.view' | 'reports.export'
  | 'datahub.view' | 'datahub.upload' | 'datahub.retry_sync'
  | 'admin.connections' | 'admin.assign_accounts'
  | 'admin.roles' | 'admin.users' | 'admin.workspace_access' | 'admin.invitations'
  | 'admin.notifications' | 'billing.view' | 'cost.billed.view'

export interface Me {
  user: { id: string; name: string; email: string; avatarInitials: string }
  roles: { id: string; name: string }[]
  /** Effective permissions per workspace slug, resolved by the server. `*` = org-wide. */
  permissions: Record<string, PermissionKey[]>
  workspaces: string[]
}

export interface Workspace {
  id: string
  slug: string
  name: string
  legalClient: string
  currency: string
  language: string
  status: 'draft' | 'active'
  category: string
  primaryKpis: MetricKey[]
  health: HealthState
  dataThrough: string | null
  connectedSources: ProviderKey[]
  counts: { briefs: number; plans: number; blueprints: number; tasks: number }
}

export interface AccountCoverage {
  id: string
  name: string
  provider: ProviderKey
  state: HealthState
  reason?: string
  lastSuccessAt?: string
}

export interface Coverage {
  dataThrough: string | null
  health: HealthState
  accounts: AccountCoverage[]
}

export interface MetricsQuery {
  metrics: MetricKey[]
  dimensions?: Dimension[]
  from: string
  to: string
  grain?: Grain
  cost?: CostMode
  currency?: string
  platform?: ProviderKey[]
  campaign?: string
}

export type MetricRow = Partial<Record<MetricKey, number>> & Partial<Record<Dimension, string>>

export interface MetricsResponse {
  rows: MetricRow[]
  totals: Partial<Record<MetricKey, number>>
  previousTotals: Partial<Record<MetricKey, number>>
  coverage: Coverage
  meta: { currency: string; cost: CostMode; fxRate: number }
}

export interface Connection {
  provider: ProviderKey
  label: string
  status: 'connected' | 'needs_reauth' | 'error' | 'not_connected' | 'coming_soon'
  accounts: { id: string; name: string; workspace: string | null; state: HealthState; reason?: string }[]
  lastSyncAt?: string
}

export interface SyncRun {
  id: string
  accountId: string
  accountName: string
  provider: ProviderKey
  startedAt: string
  status: 'succeeded' | 'partial' | 'failed' | 'running'
  rowsFetched: number
  rowsNormalized: number
  errorCode?: string
}

export interface Upload {
  id: string
  fileName: string
  uploadedAt: string
  uploadedBy: string
  status: 'normalized' | 'partial' | 'failed' | 'processing'
  rows: number
  rowsNormalized: number
  errorCode?: string
}

export interface Campaign {
  id: string
  name: string
  provider: ProviderKey
  accountName: string
  objective: Objective
  status: 'active' | 'paused' | 'ended'
  start: string
  end: string | null
  markupPct: number
  markupOverride: boolean
  flags: ('active_not_delivering' | 'over_pacing' | 'under_pacing')[]
}

export interface CampaignDetail extends Campaign {
  adGroups: { id: string; name: string; audience: string; status: string; spend: number; impressions: number; clicks: number; conversions: number }[]
  ads: { id: string; name: string; format: 'image' | 'video' | 'carousel'; hue: number; spend: number; impressions: number; clicks: number; ctr: number }[]
}

export type TargetPeriod = 'flight' | 'month' | 'week'

export interface Target {
  id: string
  scope: 'campaign' | 'workspace'
  campaignId?: string
  metric: MetricKey
  value: number
  period: TargetPeriod
  start: string
  end: string | null
}

export interface Pacing {
  targetId: string
  campaignId?: string
  campaignName?: string
  metric: MetricKey
  target: number
  expectedToDate: number
  actualToDate: number
  pace: number
  periodLabel: string
}

export interface Alert {
  id: string
  kind: 'pacing' | 'anomaly' | 'data'
  severity: 'warning' | 'critical'
  title: string
  detail: string
  campaignId?: string
  raisedAt: string
  state: 'raised' | 'acknowledged' | 'resolved'
}

export interface Insight {
  panel: string
  whatChanged: string
  why: string
  nextAction: string
  citedMetrics: MetricKey[]
  generatedAt: string
}

export interface ReportPack {
  id: string
  type: 'weekly' | 'monthly' | 'qbr'
  name: string
  trigger: 'scheduled' | 'on_demand'
  schedule?: string
  lastRunAt?: string
  lastStatus?: 'ready' | 'failed'
}

export interface ExportJob { id: string; status: 'queued' | 'running' | 'ready'; format: 'pdf' | 'xlsx' | 'csv'; url?: string }

export interface Role {
  id: string
  name: string
  protected: boolean
  permissions: PermissionKey[]
  userCount: number
}

export interface User {
  id: string
  name: string
  email: string
  roleIds: string[]
  workspaces: string[]
  clientLimits: Record<string, { exports: boolean; insights: boolean }>
  lastActiveAt?: string
}

export interface Invitation {
  id: string
  email: string
  roleId: string
  workspaces: string[]
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  sentAt: string
  expiresAt: string
}

export interface NotificationSettings {
  riskAlerts: boolean
  showAlertsToClients: boolean
  weeklyDigest: boolean
  digestRecipients: string[]
  segments: string[]
}

export type ErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION_FAILED'
  | 'PROVIDER_NOT_CONNECTED' | 'DATA_NOT_READY' | 'RATE_LIMITED' | 'CONFLICT' | 'INTERNAL'

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; requestId: string; details?: Record<string, unknown> }
}

// ---------- Monitoring (custom alert rules) ----------
export type RuleEntity = 'workspace' | 'campaign' | 'platform'
export interface RuleCondition { metric: MetricKey; op: 'above' | 'below'; value: number; count: 'absolute' | 'pct_change' }
export interface AlertRuleInput {
  name: string
  entity: RuleEntity
  entityId?: string
  conditions: RuleCondition[]
  schedule: 'continuously' | 'hourly' | 'daily'
  notify: 'instantly' | 'once_per_day' | 'weekly'
  recipients: string[]
  templateId?: string
}
export interface AlertRule extends AlertRuleInput {
  id: string
  createdAt: string
  status: { state: 'triggered' | 'ok' | 'no_data'; current?: number; previous?: number; matched?: number; window: string }
  series: number[]
}

// ---------- Saved reports (report builder) ----------
export type ReportType = 'general' | 'paid_media' | 'cross_channel' | 'meta' | 'google'
export type BuilderDim = 'campaign' | 'platform' | 'account' | 'objective' | 'day' | 'week' | 'month'
export interface SavedReportInput { name: string; type: ReportType; dimensions: BuilderDim[]; metrics: MetricKey[] }
export interface SavedReport extends SavedReportInput { id: string; createdAt: string; createdBy: string }

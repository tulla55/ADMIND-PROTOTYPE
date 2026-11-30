import type { MetricKey, ProviderKey, HealthState } from '@/api/types'

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export const MONEY_METRICS: MetricKey[] = ['spend', 'spend_media', 'spend_billed', 'cpc', 'cpm', 'cpa']
export const PCT_METRICS: MetricKey[] = ['ctr', 'vtr']

/** Placeholder for any value we can't show honestly (missing, NaN, ±Infinity, non-numeric). */
export const EMPTY = '—'
/** A metric value from the API may be missing, null, NaN, Infinity or even a string while the backend is in progress. */
export type MaybeNum = number | null | undefined
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function fmtMoney(v: MaybeNum, currency = 'USD', opts: { compact?: boolean } = {}) {
  if (!isNum(v)) return EMPTY
  const sign = currency === 'USD' ? '$' : `${currency} `
  if (opts.compact && Math.abs(v) >= 10000) return `${sign}${compact.format(v)}`
  return `${sign}${new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }).format(v)}`
}
export function fmtNum(v: MaybeNum, opts: { compact?: boolean } = {}) {
  if (!isNum(v)) return EMPTY
  return opts.compact && Math.abs(v) >= 10000 ? compact.format(v) : whole.format(v)
}
export const fmtPct = (v: MaybeNum, d = 2) => (isNum(v) ? `${v.toFixed(d)}%` : EMPTY)

/** Ratio metrics and the base they are divided by. With a zero base the ratio is undefined, not 0. */
export const RATIO_BASE: Partial<Record<MetricKey, MetricKey>> = { ctr: 'impressions', vtr: 'impressions', cpm: 'impressions', cpc: 'clicks', cpa: 'conversions' }
/** Safe division: undefined (rendered as —) when either side is missing or the base is 0. */
export const ratio = (num: MaybeNum, den: MaybeNum, scale = 1) => (isNum(num) && isNum(den) && den !== 0 ? (num / den) * scale : undefined)
/** Read a metric off a row, dropping ratios whose base is zero or missing so they show — instead of 0.00% / $0. */
export function metricValue(row: Partial<Record<MetricKey, MaybeNum>> | undefined, m: MetricKey): number | undefined {
  const v = row?.[m]
  if (!isNum(v)) return undefined
  const base = RATIO_BASE[m]
  if (base && row?.[base] === 0) return undefined
  // A cost-per of 0 only happens when nothing was spent or delivered; show it as no data.
  if ((m === 'cpa' || m === 'cpc' || m === 'cpm') && v <= 0) return undefined
  return v
}
/** 0–100 width for a progress bar. Anything non-finite or a zero/negative target gives 0, never a full bar. */
export const barPct = (value: MaybeNum, target: MaybeNum) => {
  const r = ratio(value, target, 100)
  return r === undefined || r <= 0 ? 0 : Math.min(100, r)
}

export function fmtMetric(m: MetricKey, v: MaybeNum, currency = 'USD', compactNums = true) {
  if (MONEY_METRICS.includes(m)) return fmtMoney(v, currency, { compact: compactNums })
  if (PCT_METRICS.includes(m)) return fmtPct(v)
  return fmtNum(v, { compact: compactNums })
}

export const METRIC_LABEL: Record<MetricKey, string> = {
  spend: 'Spend', spend_media: 'Media cost', spend_billed: 'Billed cost', impressions: 'Impressions', clicks: 'Clicks',
  ctr: 'CTR', cpc: 'CPC', cpm: 'CPM', conversions: 'Conversions', cpa: 'CPA', installs: 'Installs', leads: 'Leads',
  video_views: 'Video views', vtr: 'View rate',
}
/** Metrics where a decrease is good (used to colour deltas). */
export const LOWER_IS_BETTER: MetricKey[] = ['cpc', 'cpm', 'cpa']

export const PROVIDER_LABEL: Record<ProviderKey, string> = {
  meta: 'Meta', google_ads: 'Google Ads', tiktok: 'TikTok', ga4: 'GA4', gsc: 'Search Console', eskimi: 'Eskimi', ipsos: 'IPSOS', upload: 'Upload',
}
export const PROVIDER_COLOR: Record<ProviderKey, string> = {
  meta: '#1877f2', google_ads: '#ea4335', tiktok: '#111827', ga4: '#f59e0b', gsc: '#10b981', eskimi: '#8b5cf6', ipsos: '#0ea5e9', upload: '#56607A',
}
/** Softer, on-palette platform colours for chart fills. PROVIDER_COLOR stays for small identity dots. */
export const PROVIDER_CHART: Record<ProviderKey, string> = {
  meta: '#15965F', google_ads: '#F0A23A', tiktok: '#4A9BA8', ga4: '#D9734E', gsc: '#B7C26A', eskimi: '#8E7CC3', ipsos: '#6FA8DC', upload: '#9A9DB2',
}
export const HEALTH_LABEL: Record<HealthState, string> = { ok: 'Healthy', partial: 'Partial', no_data: 'No data', stale: 'Stale', error: 'Error' }
export const REASON_LABEL: Record<string, string> = {
  normalize_failed: 'Rows fetched but none could be processed',
  provider_reported_no_delivery: 'Provider confirmed no delivery in this period',
  last_success_over_24h: 'No successful sync in over 24 hours',
  some_rows_failed: 'Some rows could not be processed',
  not_assigned: 'Not assigned to a workspace',
  awaiting_first_sync: 'Waiting for first sync',
  unmapped_columns: "Columns didn't match the schema",
  no_date_column: 'No date column found',
  auth_expired: 'Connection expired — reconnect',
}

export const fmtDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts }) : '—'
export const fmtDateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }) : '—'

export const pctChange = (cur?: MaybeNum, prev?: MaybeNum) => (isNum(cur) && isNum(prev) && prev !== 0 ? ((cur - prev) / prev) * 100 : undefined)

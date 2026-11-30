import { AtSign, Database, Layers, Megaphone, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import type { BuilderDim, MetricKey, ProviderKey, ReportType } from '@/api/types'

export interface ReportTypeDef { key: ReportType; label: string; blurb: string; icon: ReactNode; platforms: ProviderKey[]; dims: BuilderDim[]; metrics: MetricKey[] }

export const REPORT_TYPES: ReportTypeDef[] = [
  { key: 'general', label: 'General', blurb: 'All sources, spend and results by month', icon: <Database size={16} />, platforms: [], dims: ['month', 'platform'], metrics: ['spend', 'impressions', 'clicks', 'leads', 'conversions'] },
  { key: 'paid_media', label: 'Paid media', blurb: 'Spend, campaigns, conversions across Meta, Google and TikTok', icon: <Megaphone size={16} />, platforms: ['meta', 'google_ads', 'tiktok'], dims: ['campaign', 'week'], metrics: ['spend', 'impressions', 'clicks', 'ctr', 'cpc'] },
  { key: 'meta', label: 'Meta report', blurb: 'Facebook and Instagram campaigns, leads and video', icon: <AtSign size={16} />, platforms: ['meta'], dims: ['campaign', 'day'], metrics: ['spend', 'impressions', 'clicks', 'leads', 'video_views'] },
  { key: 'google', label: 'Google Ads report', blurb: 'Search and display spend, clicks and conversions', icon: <Search size={16} />, platforms: ['google_ads'], dims: ['campaign', 'day'], metrics: ['spend', 'clicks', 'ctr', 'cpc', 'conversions'] },
  { key: 'cross_channel', label: 'Cross channel', blurb: 'Compare platforms side by side, by objective', icon: <Layers size={16} />, platforms: [], dims: ['platform', 'objective'], metrics: ['spend', 'impressions', 'clicks', 'leads', 'cpa'] },
]
export const reportType = (k?: string | null) => REPORT_TYPES.find((t) => t.key === k) ?? REPORT_TYPES[1]

export const DIM_LABEL: Record<BuilderDim, string> = { campaign: 'Campaign', platform: 'Platform', account: 'Ad account', objective: 'Objective', day: 'Day', week: 'Week', month: 'Month' }
export const LEVEL_DIMS: BuilderDim[] = ['campaign', 'platform', 'account', 'objective']
export const TIME_DIMS: BuilderDim[] = ['day', 'week', 'month']
export const BUILDER_METRICS: MetricKey[] = ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'leads', 'conversions', 'cpa', 'installs', 'video_views', 'vtr']

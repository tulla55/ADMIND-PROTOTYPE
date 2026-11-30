import type { Campaign, MetricRow } from '@/api/types'
import { barPct, fmtNum, fmtPct, ratio } from '@/lib/format'
import { Badge, Card, CardHeader } from '@/components/ui'

type Row = Campaign & Partial<MetricRow>

/** Impressions → video views → clicks across the workspace's video campaigns. Renders nothing when there are none. */
export function VideoFunnel({ rows }: { rows: Row[] }) {
  const video = rows.filter((r) => r.objective === 'video_views' && r.impressions !== undefined)
  if (!video.length) return null
  const f = video.reduce((a, r) => ({ impressions: a.impressions + (r.impressions ?? 0), views: a.views + (r.video_views ?? 0), clicks: a.clicks + (r.clicks ?? 0) }), { impressions: 0, views: 0, clicks: 0 })
  const steps = [['Impressions', f.impressions], ['Video views', f.views], ['Clicks', f.clicks]] as const
  return (
    <Card>
      <CardHeader title="Video funnel" subtitle={`${video.length} video campaign${video.length > 1 ? 's' : ''} · share of impressions at each step`} />
      <div className="space-y-2 p-5">
        {steps.map(([label, v], i) => {
          // An empty funnel gives 0/undefined here, so we show a grey track and —, never NaN% or a full bar.
          const w = barPct(v, f.impressions)
          return (
            <div key={label} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[0.8125rem] text-ink-soft">{label}</span>
              <div className="relative flex h-7 min-w-0 flex-1 items-center rounded bg-surface-sunken">
                {w > 0
                  ? <div className="flex h-7 items-center rounded bg-brand-500 px-2 text-xs font-medium text-white" style={{ width: `${Math.max(4, w)}%` }}>{fmtNum(v, { compact: true })}</div>
                  : <span className="px-2 text-xs font-medium text-ink-faint">{fmtNum(v, { compact: true })}</span>}
              </div>
              <span className="tabular w-14 shrink-0 text-right text-xs text-ink-soft">{i === 0 ? '' : fmtPct(ratio(v, f.impressions, 100), 1)}</span>
            </div>
          )
        })}
        <p className="pt-1 text-xs text-ink-faint"><Badge tone="neutral">Completion quartiles need provider breakdowns</Badge></p>
      </div>
    </Card>
  )
}

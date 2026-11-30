import { useState } from 'react'
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Area } from 'recharts'
import { Image as ImageIcon, LayoutPanelLeft, Play, Target as TargetIcon, X } from 'lucide-react'
import { useCampaign, useMetrics, usePacing, useSetMarkup, useTargets } from '@/api/hooks'
import type { MetricKey, Objective } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useCan } from '@/lib/permissions'
import { METRIC_LABEL, PROVIDER_LABEL, fmtDate, fmtMoney, fmtNum, fmtPct, metricValue, ratio } from '@/lib/format'
import { CampaignStatus } from './CampaignStatus'
import { Button, Card, CardHeader, Input, Sheet, Skeleton, toast } from '@/components/ui'
import { KpiCard, ProviderDot, axisProps, gridProps } from '@/components/data'
import { PacingList } from '@/components/data/Pacing'
import { ErrorPanel } from '@/components/states'
import { TargetForm } from './TargetForm'

export const OBJECTIVE_KPIS: Record<Objective, MetricKey[]> = {
  leads: ['leads', 'cpa', 'clicks', 'spend'],
  installs: ['installs', 'cpa', 'clicks', 'spend'],
  conversions: ['conversions', 'cpa', 'ctr', 'spend'],
  traffic: ['clicks', 'cpc', 'ctr', 'spend'],
  awareness: ['impressions', 'cpm', 'clicks', 'spend'],
  video_views: ['video_views', 'vtr', 'impressions', 'spend'],
}
export const OBJECTIVE_LABEL: Record<Objective, string> = { leads: 'Leads', installs: 'App installs', conversions: 'Conversions', traffic: 'Traffic', awareness: 'Awareness', video_views: 'Video views' }

function MarkupRow({ slug, id, pct, override }: { slug: string; id: string; pct: number; override: boolean }) {
  const set = useSetMarkup(slug, id)
  const [v, setV] = useState(String(pct))
  return (
    <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
      <span className="text-ink-soft">Markup</span>
      <Input type="number" min={0} max={100} value={v} onChange={(e) => setV(e.target.value)} className="h-8 w-20" aria-label="Markup percent" />
      <span className="text-ink-soft">%</span>
      <Button size="sm" disabled={set.isPending || Number(v) === pct} onClick={() => set.mutate(Number(v), { onSuccess: () => toast({ title: 'Markup updated', body: 'Billed cost is recalculated for every day of this campaign.', tone: 'good' }) })}>Save</Button>
      {override ? <button className="text-xs text-ink underline decoration-marker decoration-2 underline-offset-4 hover:decoration-ink" onClick={() => set.mutate(null, { onSuccess: () => setV('15') })}>Reset to org default (15%)</button> : <span className="text-xs text-ink-faint">Org default</span>}
    </div>
  )
}

export function CampaignDrillDown({ slug, id, onClose }: { slug: string; id: string | null; onClose: () => void }) {
  const can = useCan()
  const { query } = useFilters()
  const c = useCampaign(slug, id)
  const targets = useTargets(slug, id ?? undefined)
  const pacing = usePacing(slug)
  const [editing, setEditing] = useState(false)
  const kpis = c.data ? OBJECTIVE_KPIS[c.data.objective] : []
  const m = useMetrics(slug, { metrics: [...kpis, 'impressions', 'clicks'], ...query, campaign: id ?? undefined }, { enabled: !!id && !!c.data })
  const trend = useMetrics(slug, { metrics: ['impressions', 'clicks'], dimensions: ['date'], ...query, campaign: id ?? undefined }, { enabled: !!id })
  const myPacing = pacing.data?.filter((p) => p.campaignId === id) ?? []

  return (
    <Sheet open={!!id} onClose={() => { setEditing(false); onClose() }} title="Campaign details" width="max-w-4xl">
      <div className="flex items-start justify-between border-b border-line bg-white px-6 py-4">
        {c.isPending ? <Skeleton className="h-10 w-80" /> : c.data ? (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{c.data.name}</h2>
              <CampaignStatus c={c.data} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-ink-soft">
              <ProviderDot provider={c.data.provider} />{c.data.accountName.startsWith(PROVIDER_LABEL[c.data.provider]) ? c.data.accountName : `${PROVIDER_LABEL[c.data.provider]} · ${c.data.accountName}`} · {OBJECTIVE_LABEL[c.data.objective]} · {fmtDate(c.data.start, { day: 'numeric', month: 'short', year: 'numeric' })} – {c.data.end ? fmtDate(c.data.end, { day: 'numeric', month: 'short', year: 'numeric' }) : 'ongoing'}
            </p>
          </div>
        ) : <span />}
        <button onClick={onClose} className="rounded-lg p-1.5 text-ink-soft hover:bg-surface-sunken" aria-label="Close"><X size={18} /></button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-6">
        {c.isError && <ErrorPanel error={c.error} onRetry={() => c.refetch()} />}
        {c.data && (<>
          {can('campaigns.edit_markup') && <Card className="px-4 py-3"><MarkupRow key={c.data.markupPct} slug={slug} id={c.data.id} pct={c.data.markupPct} override={c.data.markupOverride} /></Card>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((k) => <KpiCard key={k} size="sm" metric={k} loading={m.isPending} value={metricValue(m.data?.totals, k)} previous={metricValue(m.data?.previousTotals, k)} noData={m.data && !m.data.totals.impressions && c.data!.status !== 'active'} />)}
          </div>
          <Card>
            <CardHeader title="Targets vs actual" subtitle="Targets drive pacing, the Executive target line and risk alerts"
              actions={can('targets.edit') && !editing && <Button size="sm" onClick={() => setEditing(true)}><TargetIcon size={14} /> {targets.data?.length ? 'Edit targets' : 'Set targets'}</Button>} />
            <div className="pt-2">
              {editing && targets.data ? (
                <div className="px-5 pb-4"><TargetForm slug={slug} campaignId={c.data.id} existing={targets.data} defaultMetric={kpis[0]} onDone={() => setEditing(false)} /></div>
              ) : <PacingList items={myPacing} slug={slug} compact />}
            </div>
          </Card>
          <Card>
            <CardHeader title="Daily delivery" subtitle="Impressions (left axis) and clicks (right axis)" />
            <div className="h-64 px-2 pb-3 pt-3">
              {trend.isPending ? <Skeleton className="h-full" /> : (
                <ResponsiveContainer>
                  <ComposedChart data={trend.data?.rows} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(d)} minTickGap={28} />
                    <YAxis yAxisId="l" {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} width={48} />
                    <YAxis yAxisId="r" orientation="right" {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} width={40} />
                    <Tooltip formatter={(v, n) => [fmtNum(Number(v)), METRIC_LABEL[n as MetricKey] ?? String(n)]} labelFormatter={(d) => fmtDate(String(d), { weekday: 'short', day: 'numeric', month: 'short' })} />
                    <Area yAxisId="l" type="monotone" dataKey="impressions" stroke="#15965F" fill="#15965F" fillOpacity={0.12} strokeWidth={1.5} />
                    <Line yAxisId="r" type="monotone" dataKey="clicks" stroke="#3CC879" dot={false} strokeWidth={1.5} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title={c.data.provider === 'google_ads' ? 'Ad groups' : 'Ad sets'} subtitle="Lifetime" />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[0.8125rem]">
                <thead><tr className="border-y border-line bg-surface-muted text-ink-soft">{['Name', 'Audience', 'Spend', 'Impressions', 'Clicks', 'Conversions'].map((h, i) => <th key={h} className={`px-4 py-2 font-medium first:pl-5 last:pr-5 ${i > 1 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
                <tbody>
                  {c.data.adGroups.map((g) => (
                    <tr key={g.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-2.5 pl-5 font-medium">{g.name}</td>
                      <td className="px-4 py-2.5 text-ink-soft">{g.audience}</td>
                      <td className="tabular px-4 py-2.5 text-right">{fmtMoney(g.spend, 'KES', { compact: true })}</td>
                      <td className="tabular px-4 py-2.5 text-right">{fmtNum(g.impressions, { compact: true })}</td>
                      <td className="tabular px-4 py-2.5 text-right">{fmtNum(g.clicks)}</td>
                      <td className="tabular px-4 py-2.5 pr-5 text-right">{fmtNum(g.conversions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Ads and creatives" subtitle="Lifetime, ranked by spend" />
            <div className="grid grid-cols-2 gap-3 p-5 md:grid-cols-3 lg:grid-cols-5">
              {c.data.ads.map((a) => (
                <div key={a.id} className="overflow-hidden rounded-lg border border-line">
                  <div className="flex aspect-square items-center justify-center text-white/90" style={{ background: `linear-gradient(135deg, hsl(${a.hue} 70% 55%), hsl(${(a.hue + 40) % 360} 65% 40%))` }}>
                    {a.format === 'video' ? <Play size={22} /> : a.format === 'carousel' ? <LayoutPanelLeft size={22} /> : <ImageIcon size={22} />}
                  </div>
                  <div className="space-y-0.5 p-2.5">
                    <p className="truncate text-xs font-medium">{a.name}</p>
                    <p className="tabular text-[0.6875rem] text-ink-soft">{fmtMoney(a.spend, 'KES', { compact: true })} · CTR {fmtPct(ratio(a.clicks, a.impressions, 100))}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>)}
      </div>
    </Sheet>
  )
}

import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { useCampaigns, useMetrics, usePacing, useWorkspace } from '@/api/hooks'
import type { Campaign, MetricRow } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { CAMPAIGNS_PAGE_PERMS, useCan, useSlug } from '@/lib/permissions'
import { EMPTY, PROVIDER_LABEL, fmtDate, fmtMoney, fmtNum, fmtPct, metricValue } from '@/lib/format'
import { Badge, Card, CardHeader, Skeleton } from '@/components/ui'
import { DataTable, KpiCard, PageHeader, ProviderDot } from '@/components/data'
import { FilterBar } from '@/components/data/FilterBar'
import type { FilterField } from '@/components/data/FilterChips'
import { NoAccess, QueryState } from '@/components/states'
import { PacingList } from '@/components/data/Pacing'
import { CampaignDrillDown, OBJECTIVE_LABEL } from './CampaignDrillDown'
import { CampaignStatus } from './CampaignStatus'
import { VideoFunnel } from './VideoFunnel'

type Row = Campaign & Partial<MetricRow>

const FLAG_LABEL: Record<Campaign['flags'][number], string> = { active_not_delivering: 'Active but not delivering', over_pacing: 'Over-pacing', under_pacing: 'Under-pacing' }

export default function CampaignsPage() {
  const slug = useSlug()
  const can = useCan()
  const ws = useWorkspace(slug)
  const [sp, setSp] = useSearchParams()
  const open = sp.get('campaign')
  const { query } = useFilters()
  const campaigns = useCampaigns(slug)
  const m = useMetrics(slug, { metrics: ['spend', 'impressions', 'clicks', 'ctr', 'conversions', 'cpa', 'video_views', 'vtr'], dimensions: ['campaign'], ...query })

  const rows: Row[] = useMemo(() => (campaigns.data ?? []).map((c) => {
    const r = m.data?.rows.find((x) => x.campaign === c.id)
    // Ratios with a zero base (no impressions, no conversions) become undefined so they render as —, not 0.00% / KES 0.
    return { ...c, ...(r ?? {}), ...(r ? { ctr: metricValue(r, 'ctr'), cpa: metricValue(r, 'cpa'), vtr: c.objective === 'video_views' ? metricValue(r, 'vtr') : undefined } : {}) }
  }), [campaigns.data, m.data])
  const platforms = [...new Set(campaigns.data?.map((c) => c.provider) ?? [])]
  const pacing = usePacing(slug)
  const loading = campaigns.isPending || m.isPending
  const sum = (k: 'spend' | 'conversions') => rows.reduce((t, r) => t + (r[k] ?? 0), 0)
  const prevTotals = m.data?.previousTotals
  const active = rows.filter((r) => r.status === 'active')
  const bySpend = [...rows].filter((r) => (r.spend ?? 0) > 0).sort((a, b) => (b.spend ?? 0) - (a.spend ?? 0))
  const maxSpend = bySpend[0]?.spend ?? 0
  const totalSpend = sum('spend')
  const targeted = new Set((pacing.data ?? []).map((p) => p.campaignId).filter(Boolean))
  const issues = [
    ...rows.flatMap((r) => r.flags.map((f) => ({ id: `${r.id}-${f}`, row: r, label: FLAG_LABEL[f], tone: f === 'active_not_delivering' ? 'bad' as const : 'warn' as const }))),
    ...(pacing.data ? active.filter((r) => !targeted.has(r.id)).map((r) => ({ id: `${r.id}-nt`, row: r, label: 'No target set', tone: 'neutral' as const })) : []),
  ]
  const openCampaign = (id: string) => setSp((p) => { const n = new URLSearchParams(p); n.set('campaign', id); return n })

  const filterFields: FilterField<Row>[] = [
    { key: 'name', label: 'Campaign', type: 'text', get: (r) => r.name },
    { key: 'platform', label: 'Platform', type: 'enum', get: (r) => PROVIDER_LABEL[r.provider], options: platforms.map((p) => PROVIDER_LABEL[p]) },
    { key: 'objective', label: 'Objective', type: 'enum', get: (r) => OBJECTIVE_LABEL[r.objective], options: [...new Set(rows.map((r) => OBJECTIVE_LABEL[r.objective]))] },
    { key: 'status', label: 'Status', type: 'enum', get: (r) => r.status, options: [...new Set(rows.map((r) => r.status))] },
    { key: 'spend', label: 'Spend', type: 'number', get: (r) => r.spend },
    { key: 'clicks', label: 'Clicks', type: 'number', get: (r) => r.clicks },
    { key: 'ctr', label: 'CTR', type: 'number', get: (r) => (r.ctr === undefined ? undefined : r.ctr * 100), format: (v: string) => `${v}%` },
  ]

  const columns: ColumnDef<Row, any>[] = [
    { accessorKey: 'name', header: 'Campaign', enableHiding: false, cell: ({ row: { original: c } }) => (
      <div className="min-w-[13.75rem]">
        <p className="font-medium text-ink">{c.name}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-faint"><ProviderDot provider={c.provider} />{PROVIDER_LABEL[c.provider]} · {OBJECTIVE_LABEL[c.objective]}</p>
      </div>
    ) },
    { accessorKey: 'status', header: 'Status', cell: ({ row: { original: c } }) => (
      <CampaignStatus c={c} />
    ) },
    { id: 'dates', header: 'Dates', accessorFn: (c) => c.start, cell: ({ row: { original: c } }) => <span className="whitespace-nowrap text-ink-soft">{fmtDate(c.start)} – {c.end ? fmtDate(c.end) : 'ongoing'}</span> },
    { accessorKey: 'spend', header: 'Spend', meta: { numeric: true }, cell: (i) => <span className={i.getValue() === undefined ? 'text-ink-faint' : 'whitespace-nowrap'}>{fmtMoney(i.getValue(), 'KES', { compact: true })}</span> },
    { accessorKey: 'impressions', header: 'Impressions', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue(), { compact: true }) },
    { accessorKey: 'clicks', header: 'Clicks', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'ctr', header: 'CTR', meta: { numeric: true }, cell: (i) => fmtPct(i.getValue()) },
    { accessorKey: 'conversions', header: 'Conversions', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'cpa', header: 'CPA', meta: { numeric: true }, cell: (i) => (i.getValue() ? <span className="whitespace-nowrap">{fmtMoney(i.getValue(), 'KES')}</span> : <span className="text-ink-faint">{EMPTY}</span>) },
    // View rate only means something for video campaigns; everything else shows —.
    { accessorKey: 'vtr', header: 'View rate', meta: { numeric: true }, cell: (i) => fmtPct(i.getValue()) },
  ]

  if (!CAMPAIGNS_PAGE_PERMS.some((p) => can(p))) return <NoAccess />
  return (
    <div className="space-y-5">
      <PageHeader title="Campaigns" subtitle={`${ws.data?.name ?? ''} · click a campaign for details, targets and creatives`} actions={<FilterBar platforms={platforms} />} />
      <section aria-label="Campaign totals for the selected period" className="grid grid-cols-2 rounded-panel bg-white shadow-kpi xl:grid-cols-4 xl:divide-x xl:divide-line">
        <KpiCard flat metric="impressions" label="Active campaigns" loading={loading} value={active.length} />
        <KpiCard flat metric="spend" value={totalSpend} previous={prevTotals?.spend} loading={loading} />
        <KpiCard flat metric="conversions" value={sum('conversions')} previous={prevTotals?.conversions} loading={loading} />
        <KpiCard flat metric="impressions" label="Need attention" loading={loading || pacing.isPending} value={new Set(issues.map((i) => i.row.id)).size} />
      </section>
      <Card className="pt-4">
        <QueryState q={campaigns} isEmpty={(d) => d.length === 0}>
          {() => <DataTable data={rows} columns={columns} filterFields={filterFields} onRowClick={(c) => openCampaign(c.id)} initialSort={[{ id: 'spend', desc: true }]} />}
        </QueryState>
        <div className="h-4" />
      </Card>
      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
        <Card className="pb-5">
          <CardHeader title="Share of spend" subtitle="Where the budget went in this period. Click a campaign to open it." />
          {loading ? <div className="space-y-3 px-6 pt-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-6 w-full" />)}</div>
            : !bySpend.length ? <p className="px-6 pt-6 text-[0.8125rem] text-ink-soft">No spend recorded for this period.</p> : (
            <ul className="space-y-3 px-6 pt-4">
              {bySpend.map((r) => (
                <li key={r.id}>
                  <button onClick={() => openCampaign(r.id)} className="group grid w-full grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-4 text-left text-[0.8125rem]">
                    <span className="flex min-w-0 items-center gap-2"><ProviderDot provider={r.provider} /><span className="truncate font-medium text-ink group-hover:text-brand-600">{r.name}</span></span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-surface-sunken"><span className="block h-full rounded-full bg-brand-500/80 transition-colors group-hover:bg-brand-500" style={{ width: `${Math.max(2, ((r.spend ?? 0) / maxSpend) * 100)}%` }} /></span>
                    <span className="tabular w-36 text-right text-ink-soft"><span className="font-medium text-ink">{fmtMoney(r.spend, 'KES', { compact: true })}</span> · {totalSpend ? Math.round(((r.spend ?? 0) / totalSpend) * 100) : 0}%</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="pb-2">
          <CardHeader title="Target pacing" subtitle="Delivered to date against where each target should be today" />
          <div className="mt-3 border-t border-line">
            {pacing.isPending ? <div className="space-y-3 px-6 py-4"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div> : <PacingList items={pacing.data ?? []} slug={slug} compact />}
          </div>
        </Card>
        <VideoFunnel rows={rows} />
        </div>
        <Card className="pb-3 xl:sticky xl:top-4">
          <CardHeader title="Needs attention" subtitle="Delivery and pacing flags" />
          {loading || pacing.isPending ? <div className="space-y-2 px-6 pt-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
            : !issues.length ? <p className="px-6 pb-3 pt-4 text-[0.8125rem] text-ink-soft">Every active campaign is delivering, on pace and has a target.</p> : (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {issues.slice(0, 6).map((i) => (
                <li key={i.id}>
                  <button onClick={() => openCampaign(i.row.id)} className="flex w-full items-center gap-3 px-6 py-2.5 text-left hover:bg-surface-muted">
                    <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium text-ink">{i.row.name}</span>
                    <Badge tone={i.tone}>{i.label}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <CampaignDrillDown slug={slug} id={open} onClose={() => setSp((p) => { const n = new URLSearchParams(p); n.delete('campaign'); return n })} />
    </div>
  )
}

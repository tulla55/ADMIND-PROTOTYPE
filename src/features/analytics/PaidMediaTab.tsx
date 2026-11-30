import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useCampaigns, useMetrics, usePacing } from '@/api/hooks'
import type { MetricRow, ProviderKey } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useSlug } from '@/lib/permissions'
import { METRIC_LABEL, PROVIDER_LABEL, fmtMetric, fmtMoney, fmtNum, fmtPct, metricValue, ratio } from '@/lib/format'
import { Card, CardHeader } from '@/components/ui'
import { ChartCard, DataTable, InsightPanel, ProviderDot, axisProps, gridProps, legendText } from '@/components/data'
import { EmptyState, QueryState } from '@/components/states'

export function PaidMediaTab() {
  const slug = useSlug()
  const { query } = useFilters()
  const pacing = usePacing(slug)
  const campaigns = useCampaigns(slug)
  const byPlatform = useMetrics(slug, { metrics: ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'conversions', 'cpa'], dimensions: ['platform'], ...query })
  const placement = useMetrics(slug, { metrics: ['spend', 'clicks'], dimensions: ['placement'], ...query })

  const pacingRows = (pacing.data ?? []).map((p) => ({
    name: p.campaignName ?? '', metric: METRIC_LABEL[p.metric],
    expected: Math.round(ratio(p.expectedToDate, p.target, 100) ?? 0), actual: Math.round(ratio(p.actualToDate, p.target, 100) ?? 0),
  }))
  const cols: ColumnDef<MetricRow, any>[] = [
    { accessorKey: 'platform', header: 'Platform', enableHiding: false, cell: (i) => <span className="inline-flex items-center gap-2 font-medium"><ProviderDot provider={i.getValue() as ProviderKey} />{PROVIDER_LABEL[i.getValue() as ProviderKey]}</span> },
    { accessorKey: 'spend', header: 'Spend', meta: { numeric: true }, cell: (i) => fmtMoney(i.getValue(), 'KES', { compact: true }) },
    { accessorKey: 'impressions', header: 'Impressions', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue(), { compact: true }) },
    { accessorKey: 'clicks', header: 'Clicks', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'ctr', header: 'CTR', meta: { numeric: true }, cell: (i) => fmtPct(metricValue(i.row.original, 'ctr')) },
    { accessorKey: 'cpc', header: 'CPC', meta: { numeric: true }, cell: (i) => fmtMoney(metricValue(i.row.original, 'cpc')) },
    { accessorKey: 'cpm', header: 'CPM', meta: { numeric: true }, cell: (i) => fmtMoney(metricValue(i.row.original, 'cpm')) },
    { accessorKey: 'conversions', header: 'Conversions', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'cpa', header: 'CPA', meta: { numeric: true }, cell: (i) => fmtMoney(metricValue(i.row.original, 'cpa')) },
  ]

  return (
    <div className="space-y-5">
      <InsightPanel slug={slug} panel="paid-media" query={query} />
      <ChartCard title="Target vs actual, to date" subtitle="Share of each target delivered vs where it should be today (flights are dated targets)" data={pacingRows} loading={pacing.isPending} error={pacing.error}>
        {pacingRows.length === 0 ? <EmptyState compact title="No targets set" body="Set targets from a campaign's detail panel to see pacing here." /> : (
          <ResponsiveContainer height={Math.max(180, pacingRows.length * 44)}>
            <BarChart data={pacingRows} layout="vertical" margin={{ left: 8, right: 24 }} barGap={2}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} unit="%" domain={[0, 'dataMax']} />
              <YAxis type="category" dataKey="name" {...axisProps} width={200} />
              <Tooltip formatter={(v, n) => [`${v}% of target`, n === 'actual' ? 'Delivered' : 'Expected by today']} />
              <Legend formatter={(v) => legendText(v === 'actual' ? 'Delivered' : 'Expected by today')} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="expected" fill="#D3EDDF" radius={[0, 5, 5, 0]} barSize={10} />
              <Bar dataKey="actual" fill="#15965F" radius={[0, 5, 5, 0]} barSize={10} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
      <Card className="pt-4">
        <CardHeader title="By platform" className="pb-3 pt-0" />
        <QueryState q={byPlatform} isEmpty={(d) => d.rows.length === 0}>{(d) => <DataTable data={d.rows} columns={cols} searchable={false} initialSort={[{ id: 'spend', desc: true }]} />}</QueryState>
        <div className="h-4" />
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Spend by placement" data={placement.data?.rows} loading={placement.isPending} error={placement.error}>
          <ResponsiveContainer height={240}>
            <BarChart data={placement.data?.rows} margin={{ left: 8, right: 8 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="placement" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtMetric('spend', v).replace('KES ', '')} width={48} />
              <Tooltip formatter={(v) => fmtMetric('spend', Number(v), 'KES', false)} />
              <Bar dataKey="spend" fill="#15965F" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <Card>
          <CardHeader title="Campaigns needing a target" subtitle="Without a target there's no pacing and no risk alert" />
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {(campaigns.data ?? []).filter((c) => c.status === 'active' && !pacing.data?.some((p) => p.campaignId === c.id)).map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-5 py-2.5 text-[0.8125rem]"><ProviderDot provider={c.provider} />{c.name}<Link to={`/w/${slug}/campaigns?campaign=${c.id}`} className="ml-auto text-xs font-medium text-ink underline decoration-marker decoration-2 underline-offset-4 hover:decoration-ink">Set targets</Link></li>
            ))}
            {campaigns.data && pacing.data && campaigns.data.filter((c) => c.status === 'active' && !pacing.data.some((p) => p.campaignId === c.id)).length === 0 && <li className="px-5 py-6 text-center text-[0.8125rem] text-ink-soft">Every active campaign has a target.</li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}

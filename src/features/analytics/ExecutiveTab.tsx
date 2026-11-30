import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useMetrics, usePacing, useWorkspace } from '@/api/hooks'
import type { MetricKey, ProviderKey } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useSlug } from '@/lib/permissions'
import { METRIC_LABEL, PROVIDER_CHART, PROVIDER_LABEL, fmtDate, fmtMetric, metricValue } from '@/lib/format'
import { Card, CardHeader } from '@/components/ui'
import { ChartCard, ChartLegend, InsightPanel, KpiCard, axisProps, gridProps } from '@/components/data'
import { PacingList } from '@/components/data/Pacing'
import { EmptyState, QueryState } from '@/components/states'

export const grainFor = (from: string, to: string) => ((Date.parse(to) - Date.parse(from)) / 864e5 > 60 ? 'week' : 'day') as 'week' | 'day'

export function ExecutiveTab() {
  const slug = useSlug()
  const { filters, query } = useFilters()
  const ws = useWorkspace(slug)
  const primary = (ws.data?.primaryKpis[0] ?? 'clicks') as MetricKey
  const kpis: MetricKey[] = [...new Set<MetricKey>([...(ws.data?.primaryKpis ?? []), 'spend', 'clicks', 'ctr'])].slice(0, 4)
  const totals = useMetrics(slug, { metrics: kpis, ...query }, { enabled: !!ws.data })
  const grain = grainFor(filters.from, filters.to)
  const trend = useMetrics(slug, { metrics: ['spend', primary], dimensions: ['date'], grain, ...query }, { enabled: !!ws.data })
  const mix = useMetrics(slug, { metrics: ['spend', primary], dimensions: ['platform'], ...query })
  const pacing = usePacing(slug)
  const cost = filters.cost
  const split = useMetrics(slug, { metrics: ['spend_media', 'spend_billed'], ...query }, { enabled: cost === 'both' })

  return (
    <div className="space-y-5">
      <InsightPanel slug={slug} panel="executive" query={query} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => <KpiCard key={k} metric={k} loading={totals.isPending} value={metricValue(totals.data?.totals, k)} previous={metricValue(totals.data?.previousTotals, k)} />)}
      </div>
      {cost === 'both' && split.data && (
        <Card className="flex flex-wrap gap-6 px-5 py-3 text-[0.8125rem]">
          <span>Media cost <b className="tabular">{fmtMetric('spend', split.data.totals.spend_media)}</b></span>
          <span>Billed cost <b className="tabular">{fmtMetric('spend', split.data.totals.spend_billed)}</b></span>
          <span className="text-ink-soft">Billed = media + markup. Switch to Media or Billed in the filter bar to change every money figure.</span>
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title={`${METRIC_LABEL[primary]} and spend`} subtitle={`By ${grain}`} actions={<ChartLegend items={[{ label: METRIC_LABEL[primary], color: '#15965F' }, { label: 'Spend (right axis)', color: '#6B7186', kind: 'dashed' }]} />} data={trend.data?.rows} loading={trend.isPending} error={trend.error} onRetry={() => trend.refetch()}>
          {trend.data && !trend.data.rows.length ? <EmptyState compact /> : (
            <ResponsiveContainer height={240}>
              <LineChart data={trend.data?.rows} margin={{ left: 8, right: 8 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(d)} minTickGap={24} />
                <YAxis yAxisId="l" {...axisProps} tickFormatter={(v) => fmtMetric(primary, v)} width={56} />
                <YAxis yAxisId="r" orientation="right" {...axisProps} tickFormatter={(v) => fmtMetric('spend', v).replace('KES ', '')} width={48} />
                <Tooltip formatter={(v, n) => [fmtMetric(n as MetricKey, Number(v), 'KES', false), METRIC_LABEL[n as MetricKey]]} labelFormatter={(d) => fmtDate(String(d), { day: 'numeric', month: 'short', year: 'numeric' })} />
                <Line yAxisId="l" dataKey={primary} stroke="#15965F" strokeWidth={2} dot={false} />
                <Line yAxisId="r" dataKey="spend" stroke="#6B7186" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
        <ChartCard title="Spend by platform" subtitle={`Share of ${METRIC_LABEL[primary].toLowerCase()} in tooltip`} data={mix.data?.rows} loading={mix.isPending} error={mix.error}>
          <ResponsiveContainer height={240}>
            <BarChart data={mix.data?.rows} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtMetric('spend', v).replace('KES ', '')} />
              <YAxis type="category" dataKey="platform" {...axisProps} width={84} tickFormatter={(p) => PROVIDER_LABEL[p as ProviderKey] ?? p} />
              <Tooltip formatter={(v) => fmtMetric('spend', Number(v), 'KES', false)} labelFormatter={(p) => PROVIDER_LABEL[p as ProviderKey] ?? String(p)} />
              <Bar dataKey="spend" radius={[0, 4, 4, 0]}>{mix.data?.rows.map((r) => <Cell key={String(r.platform)} fill={PROVIDER_CHART[r.platform as ProviderKey]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      <Card>
        <CardHeader title="Campaign targets" subtitle="Current period pacing" />
        <div className="pt-2"><QueryState q={pacing} compact>{(d) => <PacingList items={d} slug={slug} />}</QueryState></div>
      </Card>
    </div>
  )
}

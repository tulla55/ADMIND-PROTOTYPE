import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useMetrics } from '@/api/hooks'
import type { MetricRow, ProviderKey } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useSlug } from '@/lib/permissions'
import { PROVIDER_CHART, PROVIDER_LABEL, fmtDate, fmtMetric, fmtNum, metricValue } from '@/lib/format'
import { ChartCard, KpiCard, axisProps, gridProps, legendText } from '@/components/data'
import { grainFor } from './ExecutiveTab'

/** Pivot date×platform rows into one row per date with a column per platform. */
function pivot(rows: MetricRow[], metric: 'clicks' | 'spend') {
  const map = new Map<string, Record<string, number | string>>()
  for (const r of rows) {
    const d = String(r.date)
    const row = map.get(d) ?? { date: d }
    row[String(r.platform)] = r[metric] ?? 0
    map.set(d, row)
  }
  return [...map.values()]
}

export function DigitalTab() {
  const slug = useSlug()
  const { filters, query } = useFilters()
  const grain = grainFor(filters.from, filters.to)
  const totals = useMetrics(slug, { metrics: ['impressions', 'clicks', 'ctr', 'cpc'], ...query })
  const series = useMetrics(slug, { metrics: ['clicks'], dimensions: ['date', 'platform'], grain, ...query })
  const city = useMetrics(slug, { metrics: ['impressions', 'clicks'], dimensions: ['city'], ...query })
  const age = useMetrics(slug, { metrics: ['clicks', 'conversions'], dimensions: ['age'], ...query })
  const platforms = [...new Set(series.data?.rows.map((r) => r.platform as ProviderKey) ?? [])]
  const pivoted = series.data ? pivot(series.data.rows, 'clicks') : []

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(['impressions', 'clicks', 'ctr', 'cpc'] as const).map((k) => <KpiCard key={k} metric={k} loading={totals.isPending} value={metricValue(totals.data?.totals, k)} previous={metricValue(totals.data?.previousTotals, k)} />)}
      </div>
      <ChartCard title="Clicks by platform" subtitle={`By ${grain}`} data={pivoted} loading={series.isPending} error={series.error}>
        <ResponsiveContainer height={260}>
          <AreaChart data={pivoted} margin={{ left: 8, right: 8 }}>
            <defs>
              {platforms.map((p) => (
                <linearGradient key={p} id={`clicks-${p}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={PROVIDER_CHART[p]} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={PROVIDER_CHART[p]} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid {...gridProps} strokeDasharray="3 3" vertical />
            <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(d)} minTickGap={24} />
            <YAxis {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} width={48} />
            <Tooltip formatter={(v, n) => [fmtNum(Number(v)), PROVIDER_LABEL[n as ProviderKey]]} labelFormatter={(d) => fmtDate(String(d), { day: 'numeric', month: 'short', year: 'numeric' })} />
            <Legend formatter={(v) => legendText(PROVIDER_LABEL[v as ProviderKey])} wrapperStyle={{ fontSize: 12 }} />
            {platforms.map((p) => <Area key={p} type="monotone" dataKey={p} stroke={PROVIDER_CHART[p]} strokeWidth={1.5} fill={`url(#clicks-${p})`} dot={false} />)}
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Reach by city" subtitle="Impressions" data={city.data?.rows} loading={city.isPending} error={city.error}>
          <ResponsiveContainer height={240}>
            <BarChart data={city.data?.rows} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} />
              <YAxis type="category" dataKey="city" {...axisProps} width={72} />
              <Tooltip formatter={(v) => fmtNum(Number(v))} />
              <Bar dataKey="impressions" fill="#15965F" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Response by age" subtitle="Clicks and conversions" data={age.data?.rows} loading={age.isPending} error={age.error}>
          <ResponsiveContainer height={240}>
            <BarChart data={[...(age.data?.rows ?? [])].sort((a, b) => String(a.age).localeCompare(String(b.age)))} margin={{ left: 8, right: 8 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="age" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} width={48} />
              <Tooltip formatter={(v, n) => [fmtMetric(n as 'clicks', Number(v), 'USD', false), n === 'clicks' ? 'Clicks' : 'Conversions']} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => legendText(v === 'clicks' ? 'Clicks' : 'Conversions')} />
              <Bar dataKey="clicks" fill="#15965F" radius={[4, 4, 0, 0]} />
              <Bar dataKey="conversions" fill="#3CC879" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  )
}

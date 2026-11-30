import { Link } from "react-router-dom"
import type { ColumnDef } from '@tanstack/react-table'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useSeo, type SeoData } from '@/api/hooks'
import { useFilters } from '@/lib/filters'
import { useSlug } from '@/lib/permissions'
import { fmtDate, fmtNum } from '@/lib/format'
import { Badge, Card, CardHeader } from '@/components/ui'
import { ChartCard, ChartLegend, DataTable, KpiCard, axisProps, gridProps } from '@/components/data'
import { ConnectState, ErrorPanel, EmptyState } from '@/components/states'

type Query = SeoData['queries'][number]

export function SeoWebTab() {
  const slug = useSlug()
  const { filters } = useFilters()
  const q = useSeo(slug, { from: filters.from, to: filters.to })
  if (q.isError) return <Card><ErrorPanel error={q.error} onRetry={() => q.refetch()} /></Card>
  const d = q.data
  const sessions = d?.series.reduce((s, x) => s + x.sessions, 0)
  const users = d?.series.reduce((s, x) => s + x.users, 0)
  const branded = d?.queries.filter((x) => x.branded).reduce((s, x) => s + x.clicks, 0) ?? 0
  const allClicks = d?.queries.reduce((s, x) => s + x.clicks, 0) ?? 0
  const cols: ColumnDef<Query, any>[] = [
    { accessorKey: 'query', header: 'Query', enableHiding: false, cell: ({ row: { original: r } }) => <span className="inline-flex items-center gap-2">{r.query}{r.branded && <Badge>Branded</Badge>}</span> },
    { accessorKey: 'clicks', header: 'Clicks', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'impressions', header: 'Impressions', meta: { numeric: true }, cell: (i) => fmtNum(i.getValue()) },
    { accessorKey: 'position', header: 'Avg position', meta: { numeric: true }, cell: (i) => i.getValue().toFixed(1) },
  ]
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard metric="clicks" label="Sessions" value={sessions} loading={q.isPending} />
        <KpiCard metric="clicks" label="Users" value={users} loading={q.isPending} />
        <KpiCard metric="clicks" label="Search clicks" value={allClicks || undefined} noData={!!d && !d.queries.length} loading={q.isPending} />
        <KpiCard metric="ctr" label="Branded share of search clicks" value={allClicks ? (branded / allClicks) * 100 : undefined} noData={!!d && !d.queries.length} loading={q.isPending} />
      </div>
      <ChartCard title="Sessions and users" subtitle="GA4 · daily" data={d?.series} loading={q.isPending}
        actions={<ChartLegend items={[{ label: 'Sessions', color: '#15965F' }, { label: 'Users', color: '#4A9BA8' }]} />}>
        <ResponsiveContainer height={240}>
          <AreaChart data={d?.series} margin={{ left: 8, right: 8 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="date" {...axisProps} tickFormatter={(x) => fmtDate(x)} minTickGap={24} />
            <YAxis {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} width={48} />
            <Tooltip formatter={(v, n) => [fmtNum(Number(v)), n === 'sessions' ? 'Sessions' : 'Users']} labelFormatter={(x) => fmtDate(String(x), { day: 'numeric', month: 'short', year: 'numeric' })} />
            <Area dataKey="sessions" stroke="#15965F" fill="#15965F" fillOpacity={0.12} strokeWidth={2} />
            <Area dataKey="users" stroke="#4A9BA8" fill="#4A9BA8" fillOpacity={0.06} strokeWidth={1.75} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Traffic acquisition" subtitle="Sessions by channel" data={d?.channels} loading={q.isPending}>
          <ResponsiveContainer height={220}>
            <BarChart data={d?.channels} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtNum(v, { compact: true })} />
              <YAxis type="category" dataKey="channel" {...axisProps} width={100} />
              <Tooltip formatter={(v) => fmtNum(Number(v))} />
              <Bar dataKey="sessions" fill="#15965F" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <Card>
          <CardHeader title="Top pages" subtitle="Views and engagement rate" />
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {d?.topPages.map((p) => <li key={p.page} className="flex items-center justify-between px-5 py-2.5 text-[0.8125rem]"><span className="truncate font-mono text-xs">{p.page}</span><span className="tabular text-ink-soft">{fmtNum(p.views)} · {p.engagement}%</span></li>)}
          </ul>
        </Card>
      </div>
      <Card className="pt-4">
        <CardHeader title="Search Console queries" subtitle="Opportunities = average position 4–20, where a small lift moves a query onto page one" className="pb-3 pt-0" />
        {d && !d.queries.length ? <ConnectState provider="gsc" compact /> : d ? (
          <DataTable data={d.queries} columns={cols} initialSort={[{ id: 'clicks', desc: true }]}
            toolbar={<Badge tone="brand">{d.queries.filter((x) => x.position >= 4 && x.position <= 20).length} opportunities</Badge>} />
        ) : <EmptyState compact title="Loading queries" body="" />}
        <div className="h-4" />
      </Card>
      <Card className="flex items-center justify-between px-5 py-4 text-[0.8125rem]">
        <span><b>Rank tracking</b> <span className="text-ink-soft">· Ahrefs isn't connected. Connect it to track keyword positions over time.</span></span>
        <Link to={`/w/${slug}/datahub/sources`} className="font-medium text-ink underline decoration-marker decoration-2 underline-offset-4 hover:decoration-ink">Connect Ahrefs</Link>
      </Card>
    </div>
  )
}

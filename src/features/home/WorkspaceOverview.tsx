import { Link } from 'react-router-dom'
import { useAlerts, useCampaigns, useMetrics, usePacing, useWorkspace } from '@/api/hooks'
import type { MetricKey } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useCan, useSlug } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { fmtDateTime } from '@/lib/format'
import { Badge, Button, Card, Skeleton } from '@/components/ui'
import { HealthBadge, KpiCard, PageHeader } from '@/components/data'
import { FilterBar } from '@/components/data/FilterBar'
import { Flowchart } from '@/components/data/Flowchart'
import { QueryState } from '@/components/states'

function KpiStrip({ kpis, totals, previous, loading }: { kpis: MetricKey[]; totals?: Record<string, number>; previous?: Record<string, number>; loading: boolean }) {
  return (
    <div className="grid grid-cols-2 rounded-panel bg-white shadow-kpi xl:grid-cols-4 xl:divide-x xl:divide-line">
      {kpis.map((k) => <KpiCard flat key={k} metric={k} value={totals?.[k]} previous={previous?.[k]} loading={loading} />)}
    </div>
  )
}

export default function WorkspaceOverview() {
  const slug = useSlug()
  const can = useCan()
  const { query } = useFilters()
  const ws = useWorkspace(slug)
  const kpis: MetricKey[] = ws.data ? [...new Set<MetricKey>([...ws.data.primaryKpis, 'spend', 'clicks'])].slice(0, 4) : []
  const m = useMetrics(slug, { metrics: kpis, ...query }, { enabled: kpis.length > 0 && can('nav.analytics') })
  const campaigns = useCampaigns(slug)
  const pacing = usePacing(slug)
  const alerts = useAlerts(slug)
  const noData = m.data && m.data.coverage.accounts.length === 0
  const planning = ws.data ? ([['Briefs', ws.data.counts.briefs], ['Plans', ws.data.counts.plans], ['Blueprints', ws.data.counts.blueprints], ['Launch tasks', ws.data.counts.tasks]] as const) : []
  const planningEmpty = !!ws.data && can('nav.campaigns') && planning.every(([, n]) => !n)

  return (
    <div className="space-y-4">
      <PageHeader title={ws.data?.name ?? 'Overview'}
        subtitle={ws.data ? <>{ws.data.status === 'draft' ? <Badge>Draft</Badge> : <HealthBadge state={ws.data.health} />}<span className="whitespace-nowrap">{ws.data.category} · reporting in {ws.data.currency}</span></> : undefined}
        actions={<>
          {can('nav.analytics') && <FilterBar />}
          {can('nav.analytics') && <Link to={`/w/${slug}/analytics`}><Button variant="primary">Open analytics</Button></Link>}
        </>} />


      {noData ? (
        <Card className="p-6">
          <p className="text-[1.0625rem] font-semibold">Connect a data source to start the flowchart</p>
          <p className="mt-1 max-w-prose text-sm text-ink-soft">This workspace has no connected accounts yet. Flights, pacing and reports fill in after the first healthy sync.</p>
          <Link to={`/w/${slug}/datahub/sources`}><Button variant="primary" className="mt-4">Go to DataHub sources</Button></Link>
        </Card>
      ) : (
        <>
          {can('nav.analytics') && (
            <section aria-label="Totals for the selected period">
              <KpiStrip kpis={kpis.length ? kpis : ['spend', 'clicks', 'impressions', 'conversions']} totals={m.data?.totals} previous={m.data?.previousTotals} loading={m.isPending} />
            </section>
          )}
          {can('nav.campaigns') && (
            <Card role="region" aria-labelledby="flowchart-h" className="p-6">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <div><h2 id="flowchart-h" className="text-[1rem] font-semibold">Flowchart</h2><p className="text-[0.75rem] text-ink-faint">Planned flights against what delivered</p></div>
                <Link to={`/w/${slug}/campaigns`} className="rounded-xl bg-brand-50 px-3 py-1.5 text-[0.8125rem] font-medium text-brand-600 hover:bg-brand-100">All campaigns</Link>
              </div>
              {campaigns.isPending || pacing.isPending ? <Skeleton className="h-56 w-full" /> : (
                <Flowchart slug={slug} campaigns={campaigns.data ?? []} pacing={pacing.data ?? []} alerts={alerts.data ?? []} coverage={m.data?.coverage} />
              )}
            </Card>
          )}
        </>
      )}

      {/* Same 4-column rhythm as the KPI strip above, so card edges line up with its dividers. */}
      <div className="grid items-start gap-4 xl:grid-cols-4">
        <Card role="region" className={cn('p-6', planningEmpty ? 'xl:col-span-4' : 'xl:col-span-3')} aria-labelledby="attention-h">
          <h2 id="attention-h" className="mb-3 text-[1rem] font-semibold">Needs attention</h2>
          <QueryState q={alerts} compact isEmpty={(d) => d.length === 0} empty={<p className="py-6 text-[0.875rem] text-ink-soft">Nothing needs attention. Every flight is on plan and every account is reporting.</p>}>
            {(d) => (
              <ul className="space-y-2">
                {d.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex gap-3 rounded-2xl bg-surface-muted px-4 py-3">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.severity === 'critical' ? 'bg-bad-500' : 'bg-warn-500')} />
                    <div className="min-w-0">
                    <p className="text-[0.875rem] font-semibold leading-snug">{a.title}</p>
                    <p className="mt-1 max-w-prose text-[0.8125rem] text-ink-soft">{a.detail}</p>
                    <p className="mt-1 text-[0.75rem] text-ink-faint">Raised {fmtDateTime(a.raisedAt)}{a.state === 'acknowledged' && ', acknowledged'}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Card>
        {ws.data && can('nav.campaigns') && (planningEmpty ? (
          <Card role="region" aria-labelledby="planning-h" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4 xl:col-span-4">
            <h2 id="planning-h" className="text-[0.9375rem] font-semibold">Planning</h2>
            <p className="min-w-0 flex-1 text-[0.8125rem] text-ink-soft">No briefs, plans, blueprints or launch tasks yet. Optional: they feed targets, so skip this if planning happens elsewhere.</p>
          </Card>
        ) : (
          <Card role="region" className="p-6" aria-labelledby="planning-h">
            <h2 id="planning-h" className="mb-1 text-[1rem] font-semibold">Planning</h2>
            <p className="mb-3 text-[0.8125rem] text-ink-soft">Optional. Briefs and plans feed targets.</p>
            <dl className="grid grid-cols-2 gap-2">
              {planning.map(([l, n]) => (
                <div key={l} className="rounded-2xl bg-surface-muted px-4 py-3">
                  <dd className="tabular text-[1.5rem] font-semibold leading-none">{n}</dd>
                  <dt className="mt-1 text-[0.8125rem] text-ink-soft">{l}</dt>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </div>
  )
}

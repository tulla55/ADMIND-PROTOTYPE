import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleDashed, Download, FileText, Loader2, Plus, Table2, Trash2, XCircle } from 'lucide-react'
import { fetchExport, useAlerts, useCreateExport, useDeleteSavedReport, useMetrics, usePacing, useReports, useSavedReports, useWorkspace } from '@/api/hooks'
import { NewReportDialog } from './NewReportDialog'
import { DIM_LABEL, reportType } from './reportTypes'
import type { MetricKey } from '@/api/types'
import { useFilters } from '@/lib/filters'
import { useCan, useSlug } from '@/lib/permissions'
import { HEALTH_LABEL, REASON_LABEL, fmtDate, fmtDateTime, metricValue } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Badge, Button, Card, CardHeader, toast } from '@/components/ui'
import { HealthBadge, InsightPanel, KpiCard, PageHeader } from '@/components/data'
import { FilterBar } from '@/components/data/FilterBar'
import { NoAccess, QueryState } from '@/components/states'

function useExport(slug: string) {
  const create = useCreateExport(slug)
  const [busy, setBusy] = useState(false)
  const run = (from: string, to: string) => {
    setBusy(true)
    create.mutate({ format: 'csv', from, to }, {
      onSuccess: async (job) => {
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => setTimeout(r, 700))
          const j = await fetchExport(job.id)
          if (j.status === 'ready' && j.url) {
            setBusy(false)
            toast({ title: 'Export ready', body: 'Includes the data-coverage note at the top.', tone: 'good', action: { label: 'Download CSV', href: j.url } })
            return
          }
        }
        setBusy(false)
        toast({ title: 'Export is taking longer than usual', body: "We'll notify you when it's ready.", tone: 'neutral' })
      },
      onError: () => { setBusy(false); toast({ title: 'Export failed', tone: 'bad' }) },
    })
  }
  return { run, busy }
}

export default function ReportsPage() {
  const slug = useSlug()
  const can = useCan()
  const { filters, query } = useFilters()
  const ws = useWorkspace(slug)
  const kpis: MetricKey[] = [...new Set<MetricKey>([...(ws.data?.primaryKpis ?? []), 'spend', 'clicks'])].slice(0, 4)
  const m = useMetrics(slug, { metrics: kpis, ...query }, { enabled: !!ws.data })
  const packs = useReports(slug)
  const pacing = usePacing(slug)
  const alerts = useAlerts(slug)
  const exp = useExport(slug)
  const saved = useSavedReports(slug)
  const del = useDeleteSavedReport(slug)
  const [newOpen, setNewOpen] = useState(false)
  if (!can('reports.view')) return <NoAccess />

  const cov = m.data?.coverage
  const confidence = !cov ? undefined : cov.health === 'ok' ? 'High' : cov.health === 'partial' || cov.health === 'stale' ? 'Medium' : 'Low'
  const readiness = [
    { label: 'Paid media data', ok: !!cov && cov.accounts.some((a) => a.state === 'ok') },
    { label: 'All accounts healthy', ok: cov?.health === 'ok' },
    { label: 'Targets on active campaigns', ok: (pacing.data?.length ?? 0) > 0 },
    { label: 'Web analytics (GA4)', ok: !!cov?.accounts.some((a) => a.provider === 'ga4') },
    { label: 'ATL (IPSOS)', ok: false },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title="Reports" subtitle={`${ws.data?.name ?? ''} · ${fmtDate(filters.from, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmtDate(filters.to, { day: 'numeric', month: 'short', year: 'numeric' })}`}
        actions={<><FilterBar showCost={false} /><Button onClick={() => setNewOpen(true)}><Plus size={14} /> New report</Button>{can('reports.export') && <Button variant="primary" disabled={exp.busy} onClick={() => exp.run(filters.from, filters.to)}>{exp.busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Export</Button>}</>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => <KpiCard key={k} metric={k} loading={m.isPending} value={metricValue(m.data?.totals, k)} previous={metricValue(m.data?.previousTotals, k)} />)}
      </div>
      <InsightPanel slug={slug} panel="report" query={query} />
      <Card>
        <CardHeader title="Saved reports" subtitle="Built in the report builder. Open one to change it, refresh it or download it." actions={<Button size="sm" variant="ghost" onClick={() => setNewOpen(true)}><Plus size={14} /> New</Button>} />
        <QueryState q={saved} compact isEmpty={(d) => d.length === 0} empty={
          <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600"><Table2 size={18} /></span>
            <p className="text-[0.8125rem] text-ink-soft">No saved reports yet. Pick a type, choose breakdowns and metrics, then save.</p>
            <Button size="sm" variant="primary" onClick={() => setNewOpen(true)}>Build a report</Button>
          </div>}>
          {(list) => (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {list.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-brand-600">{reportType(r.type).icon}</span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/w/${slug}/reports/builder?type=${r.type}&saved=${r.id}`} className="text-[0.875rem] font-medium hover:text-brand-600">{r.name}</Link>
                    <p className="text-xs text-ink-soft">{reportType(r.type).label} · by {r.dimensions.map((d) => DIM_LABEL[d]).join(' → ') || 'total'} · {r.metrics.length} metrics · saved {fmtDateTime(r.createdAt)} by {r.createdBy}</p>
                  </div>
                  <Link to={`/w/${slug}/reports/builder?type=${r.type}&saved=${r.id}`}><Button size="sm">Open</Button></Link>
                  <Button size="sm" variant="ghost" onClick={() => del.mutate(r.id)} aria-label={`Delete ${r.name}`}><Trash2 size={14} /></Button>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Report packs" subtitle="Each pack stores a snapshot of data health from when it was generated" />
          <QueryState q={packs} compact>
            {(list) => (
              <ul className="mt-3 divide-y divide-line border-t border-line">
                {list.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5">
                    <FileText size={18} className="text-ink-faint" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.8125rem] font-medium">{p.name}</p>
                      <p className="text-xs text-ink-soft">{p.trigger === 'scheduled' ? `Automatic · ${p.schedule}` : 'On demand'}{p.lastRunAt && ` · last run ${fmtDateTime(p.lastRunAt)}`}</p>
                    </div>
                    {p.lastStatus === 'ready' && <Badge tone="good">Ready</Badge>}
                    {can('reports.export') && (p.trigger === 'on_demand' || p.lastRunAt
                      ? <Button size="sm" disabled={exp.busy} onClick={() => exp.run(filters.from, filters.to)}>{p.trigger === 'on_demand' ? 'Generate' : 'Download'}</Button>
                      : <span className="text-xs text-ink-faint">Runs after first healthy sync</span>)}
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Card>
        <Card>
          <CardHeader title="Data confidence" actions={cov && <HealthBadge state={cov.health} />} />
          <div className="space-y-3 p-5">
            <p className="text-2xl font-semibold">{confidence ?? '—'}</p>
            <p className="text-[0.8125rem] text-ink-soft">Based on account health for this period. Exports and packs carry this note so readers know what's missing.</p>
            <ul className="space-y-1.5">
              {cov?.accounts.filter((a) => a.state !== 'ok').map((a) => <li key={a.id} className="text-xs"><b>{a.name}</b> — {HEALTH_LABEL[a.state]}{a.reason && `: ${REASON_LABEL[a.reason] ?? a.reason}`}</li>)}
            </ul>
          </div>
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Next moves" subtitle="From open alerts" />
          <QueryState q={alerts} compact isEmpty={(d) => d.length === 0} empty={<p className="px-5 py-6 text-center text-[0.8125rem] text-ink-soft">No open issues for this period.</p>}>
            {(d) => <ul className="mt-3 divide-y divide-line border-t border-line">{d.slice(0, 4).map((a) => <li key={a.id} className="px-5 py-3"><p className="text-[0.8125rem] font-medium">{a.title}</p><p className="mt-0.5 text-xs text-ink-soft">{a.detail}</p></li>)}</ul>}
          </QueryState>
        </Card>
        <Card>
          <CardHeader title="Report readiness" subtitle="What this workspace can report on today" />
          <ul className="space-y-2.5 p-5">
            {readiness.map((r) => <li key={r.label} className="flex items-center gap-2 text-[0.8125rem]">{r.ok ? <CheckCircle2 size={16} className="text-good-500" /> : r.label.startsWith('ATL') ? <CircleDashed size={16} className="text-ink-faint" /> : <XCircle size={16} className="text-bad-500" />}<span className={cn(!r.ok && 'text-ink-soft')}>{r.label}</span></li>)}
          </ul>
        </Card>
      </div>
      <NewReportDialog slug={slug} open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  )
}

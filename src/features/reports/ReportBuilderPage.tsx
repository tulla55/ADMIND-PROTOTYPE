import { Fragment, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Calendar, Check, ChevronDown, ChevronRight, GripVertical, Maximize2, Minimize2, RefreshCw, Save, Search, X } from 'lucide-react'
import { useCampaigns, useMetrics, useSaveReport, useSavedReports } from '@/api/hooks'
import type { BuilderDim, Dimension, MetricKey, MetricRow } from '@/api/types'
import { useFilters, PRESETS } from '@/lib/filters'
import { useCan } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { METRIC_LABEL, PROVIDER_LABEL, fmtDate, fmtMetric, ratio } from '@/lib/format'
import { Button, Card, Skeleton, toast } from '@/components/ui'
import { DensityMenu, PageHeader, ZoomFrame, densityPad, downloadCsv, useDensity } from '@/components/data'
import { FilterChips, applyChips, type FilterChip, type FilterField } from '@/components/data/FilterChips'
import { ErrorPanel } from '@/components/states'
import { OBJECTIVE_LABEL } from '@/features/campaigns/CampaignDrillDown'
import { BUILDER_METRICS, DIM_LABEL, LEVEL_DIMS, TIME_DIMS, reportType } from './reportTypes'

const BASE = ['spend', 'impressions', 'clicks', 'leads', 'conversions', 'installs', 'video_views'] as const satisfies readonly MetricKey[]
type Acc = Record<(typeof BASE)[number], number>
type Leaf = { key: string; dims: Partial<Record<BuilderDim, string>>; m: Partial<Record<MetricKey, number>> }
const zero = (): Acc => ({ spend: 0, impressions: 0, clicks: 0, leads: 0, conversions: 0, installs: 0, video_views: 0 })
const add = (a: Acc, r: MetricRow) => { for (const k of BASE) a[k as keyof Acc] += Number(r[k] ?? 0) }
function derive(a: Acc): Partial<Record<MetricKey, number>> {
  return {
    ...a,
    // A zero base gives undefined (shown as —) rather than 0.00% / KES 0, which looked like real results.
    ctr: ratio(a.clicks, a.impressions, 100),
    cpc: ratio(a.spend, a.clicks),
    cpm: ratio(a.spend, a.impressions, 1000),
    cpa: ratio(a.spend, a.conversions),
    vtr: ratio(a.video_views, a.impressions, 100),
  }
}

function TreeGroup({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div>
      <button onClick={onToggle} className="flex w-full items-center gap-1.5 px-2 py-2 text-[0.8125rem] font-medium text-ink">
        {open ? <ChevronDown size={14} className="text-ink-faint" /> : <ChevronRight size={14} className="text-ink-faint" />}{label}
      </button>
      {open && <div className="space-y-0.5 pb-2">{children}</div>}
    </div>
  )
}
function CheckRow({ checked, onChange, label, hint }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-1.5 text-[0.8125rem] transition-colors', checked ? 'bg-brand-50/70 text-brand-600' : 'text-ink-soft hover:bg-surface-sunken hover:text-ink')}>
      <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-[3.75px] border', checked ? 'border-brand-500 bg-brand-500 text-white' : 'border-[#D9DAE6] bg-white')}>{checked && <Check size={11} strokeWidth={3} />}</span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
      <span className="flex-1">{label}</span>{hint && <span className="text-[0.6875rem] text-ink-faint">{hint}</span>}
    </label>
  )
}

export default function ReportBuilderPage() {
  const { slug = '' } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const can = useCan()
  const { filters, set, query } = useFilters()
  const saved = useSavedReports(slug)
  const savedId = sp.get('saved')
  const type = reportType(sp.get('type'))
  const [name, setName] = useState(sp.get('name') ?? '')
  const [dims, setDims] = useState<BuilderDim[]>(type.dims)
  const [metrics, setMetrics] = useState<MetricKey[]>(type.metrics)
  const [tab, setTab] = useState<'breakdown' | 'metrics'>('breakdown')
  const [paneQ, setPaneQ] = useState('')
  const [open, setOpen] = useState({ level: true, time: true })
  const [chips, setChips] = useState<FilterChip[]>([])
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const [sortBy, setSortBy] = useState<MetricKey | null>(null)
  const [density, setDensity] = useDensity()
  const [zoomed, setZoomed] = useState(false)
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const saveMut = useSaveReport(slug)

  // Opening a saved report restores its layout once.
  useEffect(() => {
    const r = saved.data?.find((x) => x.id === savedId)
    if (r) { setName(r.name); setDims(r.dimensions); setMetrics(r.metrics) }
  }, [saved.data, savedId])

  const timeDim = dims.find((d) => TIME_DIMS.includes(d))
  const apiDims = useMemo(() => {
    const s = new Set<Dimension>()
    if (dims.includes('campaign') || dims.includes('objective')) s.add('campaign')
    if (dims.includes('platform')) s.add('platform')
    if (dims.includes('account')) s.add('account')
    if (timeDim) s.add('date')
    return [...s]
  }, [dims, timeDim])
  const platform = filters.platform.length ? filters.platform : type.platforms
  const q = useMetrics(slug, { ...query, platform, metrics: [...BASE], dimensions: apiDims, grain: timeDim === 'week' ? 'week' : timeDim === 'month' ? 'month' : 'day' })
  const camps = useCampaigns(slug)
  const campById = useMemo(() => new Map((camps.data ?? []).map((c) => [c.id, c])), [camps.data])
  const accName = useMemo(() => new Map((q.data?.coverage.accounts ?? []).map((a) => [a.id, a.name])), [q.data])

  const label = (d: BuilderDim, v?: string) => {
    if (v === undefined) return '—'
    if (d === 'campaign') return campById.get(v)?.name ?? v
    if (d === 'platform') return PROVIDER_LABEL[v as keyof typeof PROVIDER_LABEL] ?? v
    if (d === 'account') return accName.get(v) ?? v
    if (d === 'objective') return OBJECTIVE_LABEL[v as keyof typeof OBJECTIVE_LABEL] ?? v
    if (d === 'month') return fmtDate(v, { month: 'short', year: 'numeric' })
    if (d === 'week') return `Week of ${fmtDate(v, { day: 'numeric', month: 'short' })}`
    return fmtDate(v, { day: 'numeric', month: 'short', year: 'numeric' })
  }

  // Aggregate API rows to the chosen dimensions (objective is derived from campaign client-side).
  const leaves: Leaf[] = useMemo(() => {
    const map = new Map<string, { dims: Partial<Record<BuilderDim, string>>; acc: Acc }>()
    for (const r of q.data?.rows ?? []) {
      const d: Partial<Record<BuilderDim, string>> = {}
      for (const k of dims) {
        if (k === 'campaign') d.campaign = r.campaign
        else if (k === 'objective') d.objective = campById.get(r.campaign ?? '')?.objective
        else if (k === 'platform') d.platform = r.platform
        else if (k === 'account') d.account = r.account
        else d[k] = r.date
      }
      const key = dims.map((k) => d[k]).join('|')
      let g = map.get(key)
      if (!g) { g = { dims: d, acc: zero() }; map.set(key, g) }
      add(g.acc, r)
    }
    return [...map.entries()].map(([key, g]) => ({ key, dims: g.dims, m: derive(g.acc) }))
  }, [q.data, dims, campById])

  const fields: FilterField<Leaf>[] = useMemo(() => [
    ...dims.map((d) => ({
      key: d, label: DIM_LABEL[d], type: (d === 'campaign' ? 'text' : TIME_DIMS.includes(d) ? 'text' : 'enum') as FilterField<Leaf>['type'],
      get: (l: Leaf) => label(d, l.dims[d]),
      options: [...new Set(leaves.map((l) => label(d, l.dims[d])))].sort(),
    })),
    ...metrics.map((m) => ({ key: m, label: METRIC_LABEL[m], type: 'number' as const, get: (l: Leaf) => l.m[m] })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [dims, metrics, leaves])
  const visible = useMemo(() => applyChips(leaves, chips, fields), [leaves, chips, fields])

  // Group by the first dimension; the rest become child rows under an "All" subtotal.
  const groups = useMemo(() => {
    const first = dims[0]
    const by = new Map<string, Leaf[]>()
    for (const l of visible) { const k = first ? l.dims[first] ?? '' : 'all'; by.set(k, [...(by.get(k) ?? []), l]) }
    const out = [...by.entries()].map(([k, rows]) => {
      const acc = zero()
      rows.forEach((r) => BASE.forEach((b) => { acc[b as keyof Acc] += Number(r.m[b] ?? 0) }))
      return { key: k, rows, total: derive(acc) }
    })
    const metric = sortBy ?? metrics[0]
    if (first && TIME_DIMS.includes(first) && !sortBy) out.sort((a, b) => a.key.localeCompare(b.key))
    else if (metric) out.sort((a, b) => (b.total[metric] ?? 0) - (a.total[metric] ?? 0))
    for (const g of out) {
      const second = dims[1]
      if (second && TIME_DIMS.includes(second)) g.rows.sort((a, b) => String(a.dims[second]).localeCompare(String(b.dims[second])))
      else if (metric) g.rows.sort((a, b) => (b.m[metric] ?? 0) - (a.m[metric] ?? 0))
    }
    return out
  }, [visible, dims, metrics, sortBy])
  const grand = useMemo(() => { const acc = zero(); visible.forEach((r) => BASE.forEach((b) => { acc[b as keyof Acc] += Number(r.m[b] ?? 0) })); return derive(acc) }, [visible])

  const toggleDim = (d: BuilderDim) => setDims((s) => {
    if (s.includes(d)) return s.filter((x) => x !== d)
    const next = TIME_DIMS.includes(d) ? s.filter((x) => !TIME_DIMS.includes(x)) : s
    return next.length >= 3 ? next : [...next, d]
  })
  const toggleMetric = (m: MetricKey) => setMetrics((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))
  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault()
    if (dragIdx === null || dragIdx === to) return
    setDims((s) => { const n = [...s]; const [x] = n.splice(dragIdx, 1); n.splice(to, 0, x); return n })
    setDragIdx(null)
  }
  const flat = () => groups.flatMap((g) => g.rows.map((r) => ({
    ...Object.fromEntries(dims.map((d) => [DIM_LABEL[d], label(d, r.dims[d])])),
    ...Object.fromEntries(metrics.map((m) => [METRIC_LABEL[m], r.m[m] ?? ''])),
  })))
  const doSave = () => saveMut.mutate({ name: name || `${type.label} report`, type: type.key, dimensions: dims, metrics }, {
    onSuccess: (r) => { toast({ title: 'Report saved', body: `“${r.name}” is listed under Report packs → Saved reports.`, tone: 'good' }); if (!name) setName(r.name) },
    onError: (e) => toast({ title: 'Could not save', body: (e as Error).message, tone: 'bad' }),
  })
  const pad = densityPad[density]
  const paneMatch = (s: string) => s.toLowerCase().includes(paneQ.toLowerCase())

  return (
    <div className="space-y-5">
      <PageHeader title="Report builder" subtitle={<span className="inline-flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-50 text-brand-600 [&>svg]:h-3 [&>svg]:w-3">{type.icon}</span>{type.label} report · pick breakdowns and metrics, then save</span>}
        actions={<>
          <Button onClick={() => nav(`/w/${slug}/reports`)}><ArrowLeft size={14} /> All reports</Button>
          <Button onClick={() => downloadCsv((name || 'report').toLowerCase().replace(/\s+/g, '-'), flat())} disabled={!can('reports.export', slug) || !visible.length} title={can('reports.export', slug) ? 'Download CSV' : 'Exports are turned off for you'}>Download</Button>
          <Button variant="primary" onClick={doSave} disabled={saveMut.isPending || !metrics.length}><Save size={14} /> Save</Button>
        </>} />
      <Card className="overflow-visible">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-6 py-3.5">
          <label htmlFor="report-name" className="text-[0.75rem] font-medium text-ink-soft">Name</label>
          <input id="report-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`New ${type.label.toLowerCase()} report`}
            className="min-w-[13.75rem] flex-1 bg-transparent text-[0.9375rem] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-faint" />
        </div>
        <div className="flex items-center gap-2 px-6 py-3">
          <FilterChips fields={fields} chips={chips} onChange={setChips} placeholder="+ filter or search" />
        </div>
      </Card>


      <ZoomFrame zoomed={zoomed} onExit={() => setZoomed(false)}>
        <Card className={cn('grid overflow-hidden', zoomed ? 'h-full grid-cols-1 rounded-none shadow-none lg:grid-cols-[16.25rem_minmax(0,1fr)]' : 'grid-cols-1 lg:grid-cols-[16.25rem_minmax(0,1fr)]')}>
          {/* Left pane: stacks above the table below lg */}
          <div className="border-b border-line lg:border-b-0 lg:border-r">
            <div className="flex border-b border-line px-3">
              {(['breakdown', 'metrics'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cn('-mb-px flex-1 border-b-2 py-3.5 text-[0.875rem] capitalize transition-colors', tab === t ? 'border-brand-500 font-medium text-brand-600' : 'border-transparent text-ink-soft hover:text-ink')}>{t}</button>
              ))}
            </div>
            <div className="p-3">
              <div className="relative mb-2">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input value={paneQ} onChange={(e) => setPaneQ(e.target.value)} placeholder="Search data" className="h-9 w-full rounded-xl bg-surface-sunken pl-8 pr-3 text-[0.8125rem] outline-none placeholder:text-ink-faint focus:bg-white focus:ring-2 focus:ring-brand-100" />
              </div>
              {tab === 'breakdown' ? (
                <>
                  <TreeGroup label="Level" open={open.level} onToggle={() => setOpen((o) => ({ ...o, level: !o.level }))}>
                    {LEVEL_DIMS.filter((d) => paneMatch(DIM_LABEL[d])).map((d) => <CheckRow key={d} checked={dims.includes(d)} onChange={() => toggleDim(d)} label={DIM_LABEL[d]} />)}
                  </TreeGroup>
                  <TreeGroup label="Time" open={open.time} onToggle={() => setOpen((o) => ({ ...o, time: !o.time }))}>
                    {TIME_DIMS.filter((d) => paneMatch(DIM_LABEL[d])).map((d) => <CheckRow key={d} checked={dims.includes(d)} onChange={() => toggleDim(d)} label={DIM_LABEL[d]} hint="one at a time" />)}
                  </TreeGroup>
                  <div className="mt-2 rounded-2xl bg-surface-muted p-3">
                    <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-faint">Row order · drag to change</p>
                    <div className="mt-2 space-y-1">
                      {dims.map((d, i) => (
                        <div key={d} draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, i)}
                          className={cn('flex cursor-grab items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 text-[0.8125rem] shadow-card active:cursor-grabbing', dragIdx === i && 'opacity-50')}>
                          <GripVertical size={13} className="text-ink-faint" /><span className="text-[0.6875rem] text-ink-faint">{i + 1}</span>{DIM_LABEL[d]}
                          <button onClick={() => toggleDim(d)} className="ml-auto text-ink-faint hover:text-ink" aria-label={`Remove ${DIM_LABEL[d]}`}><X size={12} /></button>
                        </div>
                      ))}
                      {!dims.length && <p className="text-[0.75rem] text-ink-faint">No breakdown: one total row.</p>}
                      {dims.length >= 3 && <p className="text-[0.6875rem] text-ink-faint">Up to 3 breakdowns.</p>}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-0.5 pt-1">
                  {BUILDER_METRICS.filter((m) => paneMatch(METRIC_LABEL[m])).map((m) => <CheckRow key={m} checked={metrics.includes(m)} onChange={() => toggleMetric(m)} label={METRIC_LABEL[m]} />)}
                </div>
              )}
            </div>
          </div>

          {/* Result */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
              <Button variant="ghost" size="sm" onClick={() => q.refetch()} title="Refresh"><RefreshCw size={14} className={cn(q.isFetching && 'animate-spin')} /><span className="text-[0.75rem] text-ink-faint">{q.isFetching ? 'updating' : 'live'}</span></Button>
              <Button variant="ghost" size="sm" onClick={() => setZoomed((z) => !z)} aria-label={zoomed ? 'Back to normal view' : 'Zoom in'}>{zoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</Button>
              <DensityMenu value={density} onChange={setDensity} />
              <div className="ml-auto flex items-center gap-2 text-[0.8125rem] text-ink-soft">
                Report for <Calendar size={14} className="text-ink-faint" />
                <select value={filters.range} onChange={(e) => set({ range: e.target.value, from: undefined, to: undefined })} className="cursor-pointer bg-transparent font-medium text-ink outline-none">
                  {PRESETS.map((p) => <option key={p.key} value={p.key}>last {p.label}</option>)}
                  {filters.range === 'custom' && <option value="custom">custom range</option>}
                </select>
              </div>
            </div>
            {q.isError ? <div className="p-6"><ErrorPanel error={q.error} onRetry={() => q.refetch()} /></div> : !metrics.length ? (
              <p className="px-6 py-16 text-center text-[0.8125rem] text-ink-soft">Pick at least one metric in the Metrics tab.</p>
            ) : (
              <div className="overflow-auto">
                <table className="w-full text-[0.8125rem]">
                  <thead>
                    <tr className="border-b border-line">
                      {dims.map((d) => <th key={d} className="whitespace-nowrap px-4 py-3 text-left font-medium text-ink-soft first:pl-6">{DIM_LABEL[d]}</th>)}
                      {!dims.length && <th className="px-6 py-3 text-left font-medium text-ink-soft">Total</th>}
                      {metrics.map((m) => (
                        <th key={m} className="whitespace-nowrap px-4 py-3 text-right font-medium text-ink-soft last:pr-6">
                          <button onClick={() => setSortBy((s) => (s === m ? null : m))} className={cn('inline-flex items-center gap-1 hover:text-ink', sortBy === m && 'text-brand-600')}>{METRIC_LABEL[m]}<ChevronDown size={12} className={cn(sortBy === m ? 'opacity-100' : 'opacity-30')} /></button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {q.isPending ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={dims.length + metrics.length + 1} className="px-6 py-2"><Skeleton className="h-5 w-full" /></td></tr>) : groups.map((g) => {
                      const isCollapsed = collapsedGroups.has(g.key)
                      const hasChildren = dims.length > 1
                      return (
                        <Fragment key={g.key}>
                          <tr className="border-b border-line/70 bg-surface-muted/60">
                            <td className={cn('whitespace-nowrap px-4 pl-6', pad)}>
                              <button onClick={() => hasChildren && setCollapsedGroups((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n })} className="inline-flex items-center gap-1.5 font-medium text-brand-600">
                                {hasChildren && (isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />)}{dims[0] ? label(dims[0], g.key) : 'All data'}
                              </button>
                            </td>
                            {dims.slice(1).map((d) => <td key={d} className={cn('px-4 text-ink-faint', pad)}>All</td>)}
                            {metrics.map((m) => <td key={m} className={cn('tabular px-4 text-right font-medium last:pr-6', pad)}>{fmtMetric(m, g.total[m], 'KES', false)}</td>)}
                          </tr>
                          {hasChildren && !isCollapsed && g.rows.map((r) => (
                            <tr key={r.key} className="border-b border-line/50">
                              <td className={cn('px-4 pl-6', pad)} />
                              {dims.slice(1).map((d) => <td key={d} className={cn('whitespace-nowrap px-4 text-ink-soft', pad)}>{label(d, r.dims[d])}</td>)}
                              {metrics.map((m) => <td key={m} className={cn('tabular px-4 text-right last:pr-6', pad)}>{fmtMetric(m, r.m[m], 'KES', false)}</td>)}
                            </tr>
                          ))}
                        </Fragment>
                      )
                    })}
                    {!q.isPending && !groups.length && <tr><td colSpan={dims.length + metrics.length + 1} className="px-6 py-14 text-center text-ink-soft">No rows for this period{chips.length ? ' and these filters' : ''}.</td></tr>}
                  </tbody>
                  {!q.isPending && groups.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-line">
                        <td colSpan={Math.max(dims.length, 1)} className="px-6 py-3.5 text-ink-soft">Results from {groups.length} {dims[0] ? DIM_LABEL[dims[0]].toLowerCase() + (groups.length === 1 ? '' : 's') : 'total'}</td>
                        {metrics.map((m) => <td key={m} className="tabular px-4 py-3.5 text-right font-semibold last:pr-6">{fmtMetric(m, grand[m], 'KES', false)}</td>)}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </Card>
      </ZoomFrame>
    </div>
  )
}

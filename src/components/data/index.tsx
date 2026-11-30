import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState, type VisibilityState,
} from '@tanstack/react-table'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, ChevronUp, Columns3, Download, Maximize2, Minimize2, Rows2, Rows3, Rows4, Search, Sparkles } from 'lucide-react'
import { FilterChips, applyChips, type FilterChip, type FilterField } from './FilterChips'
import type { HealthState, MetricKey, ProviderKey } from '@/api/types'
import { useInsight } from '@/api/hooks'
import { EMPTY, HEALTH_LABEL, LOWER_IS_BETTER, METRIC_LABEL, PROVIDER_COLOR, fmtMetric, isNum, pctChange } from '@/lib/format'
import { useCan } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { Badge, Button, Card, CardHeader, Input, Skeleton } from '@/components/ui'
import { ErrorPanel } from '@/components/states'

// ---------- Health ----------
const healthTone: Record<HealthState, 'good' | 'warn' | 'bad' | 'nodata'> = { ok: 'good', partial: 'warn', stale: 'warn', no_data: 'nodata', error: 'bad' }
export const HealthBadge = ({ state }: { state: HealthState }) => <Badge tone={healthTone[state]} dot>{HEALTH_LABEL[state]}</Badge>

export const ProviderDot = ({ provider, className }: { provider: ProviderKey; className?: string }) =>
  <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)} style={{ background: PROVIDER_COLOR[provider] }} />

// ---------- KPI ----------
export function KpiCard({ metric, value, previous, currency = 'KES', target, loading, noData, label, dark, flat, size = 'md' }: {
  /** 'sm' for narrow containers such as the campaign drawer. */
  size?: 'md' | 'sm'
  dark?: boolean; flat?: boolean; metric: MetricKey; value?: number; previous?: number; currency?: string; target?: { pace: number; label: string }; loading?: boolean; noData?: boolean; label?: string
}) {
  const delta = pctChange(value, previous)
  const good = delta === undefined ? undefined : LOWER_IS_BETTER.includes(metric) ? delta < 0 : delta > 0
  return (
    <div className={cn('px-5 pb-3.5 pt-4', dark ? 'text-white' : flat ? '' : 'rounded-panel bg-white shadow-kpi')}>
      <p className={cn('text-[0.75rem] font-semibold uppercase tracking-[0.06em]', dark ? 'text-white/70' : 'text-ink-mid')}>{label ?? METRIC_LABEL[metric]}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-24" /> : noData || !isNum(value) ? (
        <p className={cn('tabular mt-1.5 whitespace-nowrap font-display font-semibold leading-none text-nodata-500', size === 'sm' ? 'text-[1.5rem]' : 'text-[2rem]')} title="No data reported for this period">{EMPTY}<span className="ml-2 align-middle text-[0.8125rem] font-medium">No data</span></p>
      ) : (
        <p className={cn('tabular mt-1.5 whitespace-nowrap font-display font-semibold leading-none tracking-[-0.02em] text-ink', size === 'sm' ? 'text-[1.5rem]' : 'text-[2rem]')}>{fmtMetric(metric, value, currency)}</p>
      )}
      <div className="tabular mt-2 flex min-h-[1.25rem] items-center gap-2 text-xs">
        {!loading && !noData && delta !== undefined && Math.abs(delta) >= 0.05 && (
          <span className={cn('inline-flex items-center font-medium', good ? (dark ? 'text-good-500' : 'text-good-700') : (dark ? 'text-bad-500' : 'text-bad-700'))}>
            {delta > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(delta).toFixed(1)}%
          </span>
        )}
        {!loading && !noData && delta !== undefined && <span className={cn('whitespace-nowrap', dark ? 'text-white/50' : 'text-ink-faint')}>{size === 'sm' ? 'vs prev.' : 'vs previous period'}</span>}
        {target && isNum(target.pace) && <span className={cn('ml-auto font-medium', target.pace < 0.8 ? 'text-bad-700' : target.pace > 1.2 ? 'text-warn-700' : 'text-good-700')}>{Math.round(target.pace * 100)}% of pace</span>}
      </div>
    </div>
  )
}

// ---------- Chart card ----------
export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = `${name}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
export function ChartCard({ title, subtitle, actions, children, data, height = 260, className, loading, error, onRetry }: {
  title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; data?: Record<string, unknown>[]; height?: number; className?: string; loading?: boolean; error?: unknown; onRetry?: () => void
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} subtitle={subtitle} actions={<>{actions}{data && data.length > 0 && <Button variant="ghost" size="sm" onClick={() => downloadCsv(title.toLowerCase().replace(/\s+/g, '-'), data)} aria-label="Download CSV"><Download size={14} /></Button>}</>} />
      <div className="px-3 pb-4 pt-3" style={{ minHeight: height }}>
        {loading ? <Skeleton className="mx-2" /> : error ? <ErrorPanel error={error} onRetry={onRetry} compact /> : children}
      </div>
    </Card>
  )
}

/**
 * HTML legend for chart headers. Text is always ink-mid, so a light series colour (e.g. "Expected") stays readable;
 * the colour lives only in the swatch. Line series get a line swatch, dashed when the series is dashed.
 */
export function ChartLegend({ items }: { items: { label: string; color: string; kind?: 'line' | 'dashed' | 'box' }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legend">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5 text-[0.75rem] font-medium text-ink-mid">
          {it.kind === 'box'
            ? <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
            : <span className="w-4" style={{ borderTop: `2px ${it.kind === 'dashed' ? 'dashed' : 'solid'} ${it.color}` }} />}
          {it.label}
        </li>
      ))}
    </ul>
  )
}
/** For Recharts <Legend formatter>: keep the label in ink, not the series colour. */
export const legendText = (label: string) => <span className="text-[0.75rem] font-medium text-ink-mid">{label}</span>

// ---------- Row density ----------
export type Density = 'short' | 'readable' | 'tall'
const DENSITY_KEY = 'admind.density'
export const densityPad: Record<Density, string> = { short: 'py-1.5', readable: 'py-3', tall: 'py-4' }
export function useDensity() {
  const [d, setD] = useState<Density>(() => { try { return (localStorage.getItem(DENSITY_KEY) as Density) || 'readable' } catch { return 'readable' } })
  return [d, (v: Density) => { setD(v); try { localStorage.setItem(DENSITY_KEY, v) } catch { /* ignore */ } }] as const
}
const DENSITY_ICON: Record<Density, ReactNode> = { short: <Rows4 size={14} />, readable: <Rows3 size={14} />, tall: <Rows2 size={14} /> }
export function DensityMenu({ value, onChange }: { value: Density; onChange: (d: Density) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)} aria-label="Row density" title="Row density">{DENSITY_ICON[value]}</Button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-40 rounded-2xl bg-white p-1.5 shadow-pop" onMouseLeave={() => setOpen(false)}>
          {(['short', 'readable', 'tall'] as const).map((d) => (
            <button key={d} onClick={() => { onChange(d); setOpen(false) }} className={cn('flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[0.8125rem] capitalize hover:bg-surface-sunken', d === value && 'text-brand-600')}>
              {DENSITY_ICON[d]}{d}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
/** Full-screen "zoomed in" container with a way back. */
export function ZoomFrame({ zoomed, onExit, children }: { zoomed: boolean; onExit: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!zoomed) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onExit()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [zoomed, onExit])
  if (!zoomed) return <>{children}</>
  return (
    <div className="fixed inset-0 z-40 bg-[#14162B]/15 p-6 backdrop-blur-[2px]">
      <div className="relative h-full overflow-auto rounded-panel bg-white py-4 shadow-pop">
        {children}
        <button onClick={onExit} className="fixed bottom-10 right-10 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[0.75rem] text-ink-soft shadow-pop hover:text-ink"><Minimize2 size={14} /> Back to normal view</button>
      </div>
    </div>
  )
}

// ---------- Data table ----------
export function DataTable<T>({ data, columns, onRowClick, searchable = true, pageSize = 10, initialSort, empty, toolbar, filterFields, initialChips }: {
  data: T[]; columns: ColumnDef<T, any>[]; onRowClick?: (row: T) => void; searchable?: boolean; pageSize?: number; initialSort?: SortingState; empty?: ReactNode; toolbar?: ReactNode
  filterFields?: FilterField<T>[]; initialChips?: FilterChip[]
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSort ?? [])
  const [globalFilter, setGlobalFilter] = useState('')
  const [visibility, setVisibility] = useState<VisibilityState>({})
  const [colsOpen, setColsOpen] = useState(false)
  const [chips, setChips] = useState<FilterChip[]>(initialChips ?? [])
  const [density, setDensity] = useDensity()
  const [zoomed, setZoomed] = useState(false)
  const filtered = useMemo(() => (filterFields ? applyChips(data, chips, filterFields) : data), [data, chips, filterFields])
  const table = useReactTable({
    data: filtered, columns, state: { sorting, globalFilter, columnVisibility: visibility },
    onSortingChange: setSorting, onGlobalFilterChange: setGlobalFilter, onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize } },
  })
  useEffect(() => { table.setPageSize(zoomed ? 1000 : pageSize) }, [zoomed, pageSize, table])
  const rows = table.getRowModel().rows
  const pad = densityPad[density]
  return (
    <ZoomFrame zoomed={zoomed} onExit={() => setZoomed(false)}>
      {(searchable || toolbar || filterFields) && (
        <div className="flex items-center gap-2 border-b border-line px-6 pb-3">
          {filterFields ? <FilterChips fields={filterFields} chips={chips} onChange={setChips} />
            : searchable && <div className="relative max-w-xs flex-1"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" /><Input placeholder="Search" value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} className="h-8 border-transparent bg-surface-sunken pl-8" /></div>}
          {toolbar}
          <div className="relative ml-auto flex shrink-0 items-center">
            <DensityMenu value={density} onChange={setDensity} />
            <Button variant="ghost" size="sm" onClick={() => setZoomed((v) => !v)} aria-label={zoomed ? 'Back to normal view' : 'Zoom in table'} title="Zoom in table">{zoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</Button>
            <Button variant="ghost" size="sm" onClick={() => setColsOpen((v) => !v)} aria-label="Columns" title="Columns"><Columns3 size={14} /></Button>
            {colsOpen && (
              <div className="absolute right-0 top-full z-20 mt-1 w-52 rounded-2xl bg-white p-2 shadow-pop" onMouseLeave={() => setColsOpen(false)}>
                {table.getAllLeafColumns().filter((c) => c.getCanHide()).map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[0.8125rem] hover:bg-surface-sunken">
                    <input type="checkbox" className="accent-brand-500" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} />
                    {typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[0.8125rem]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line">
                {hg.headers.map((h) => {
                  const numeric = (h.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric
                  return (
                    <th key={h.id} className={cn('whitespace-nowrap px-4 py-3 font-medium text-ink-soft first:pl-6 last:pr-6', numeric ? 'text-right' : 'text-left')}>
                      {h.isPlaceholder ? null : (
                        <button className={cn('inline-flex items-center gap-1', h.column.getCanSort() && 'hover:text-ink')} onClick={h.column.getToggleSortingHandler()} disabled={!h.column.getCanSort()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {h.column.getIsSorted() === 'asc' ? <ChevronUp size={12} /> : h.column.getIsSorted() === 'desc' ? <ChevronDown size={12} /> : null}
                        </button>
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} onClick={onRowClick ? () => onRowClick(r.original) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(r.original) } } : undefined}
                className={cn('border-b border-line/70 last:border-0', onRowClick && 'row-link')}>
                {r.getVisibleCells().map((cell) => {
                  const numeric = (cell.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric
                  return <td key={cell.id} className={cn('px-4 first:pl-6 last:pr-6', pad, numeric && 'tabular whitespace-nowrap text-right')}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (empty ?? <p className="px-6 py-10 text-center text-[0.8125rem] text-ink-soft">No rows match{chips.length ? ' these filters' : ''}.</p>)}
      </div>
      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-between px-6 pt-3 text-xs text-ink-soft">
          <span>{table.getFilteredRowModel().rows.length} rows · page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}</span>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Previous</Button>
            <Button size="sm" variant="ghost" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</Button>
          </div>
        </div>
      )}
    </ZoomFrame>
  )
}

// ---------- AI insight ----------
/** Recommendation first: the next action is the headline, with the evidence underneath and a way to act on it. */
export function InsightPanel({ slug, panel, query, className }: { slug: string; panel: string; query: object; className?: string }) {
  const can = useCan()
  const allowed = can('analytics.insights.view')
  const q = useInsight(slug, panel, query, allowed)
  if (!allowed) return null
  return (
    <div className={cn('relative overflow-hidden rounded-panel bg-gradient-to-r from-brand-50 via-brand-50/40 to-white shadow-[0_0_0_1px_theme(colors.brand.100)]', className)}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-500" />
      <div className="flex flex-col gap-4 py-5 pl-6 pr-5 lg:flex-row lg:items-start">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white shadow-[0_4px_12px_-4px_rgba(21,150,95,0.6)]"><Sparkles size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-brand-700">AI insight · Recommended action</p>
          {q.isPending ? (
            <div className="mt-2 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></div>
          ) : q.isError ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} compact /> : (
            <>
              <p className="mt-1 text-[1.0625rem] font-semibold leading-snug text-ink">{q.data.nextAction}</p>
              <dl className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2">
                {([['What changed', q.data.whatChanged], ['Why', q.data.why]] as const).map(([h, body]) => (
                  <div key={h}>
                    <dt className="text-[0.75rem] font-semibold text-ink-soft">{h}</dt>
                    <dd className="mt-1 text-[0.8125rem] leading-relaxed text-ink-mid">{body}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[0.6875rem] text-ink-faint">Generated from the reconciled ledger · numbers checked before showing</p>
            </>
          )}
        </div>
        {q.isSuccess && (
          <Link to={`/w/${slug}/campaigns`} className="shrink-0">
            <Button variant="primary">Review campaigns <ArrowRight size={14} /></Button>
          </Link>
        )}
      </div>
    </div>
  )
}

// ---------- Page header ----------
/**
 * One locked header block for every page, so the canvas starts at the same y on every route:
 *  - title row, fixed 72px: title + one-line context on the left, page controls on the right
 *  - sub-bar, fixed 44px with a hairline: tabs on the left, an optional toolbar on the right.
 *    Pages with neither still render the empty bar, which keeps the content from jumping when you switch routes.
 * Heights are in px on purpose: the app's rem is scaled to 80%.
 */
export const PAGE_HEADER_TITLE_H = 72
export const PAGE_HEADER_BAR_H = 44
export function PageHeader({ title, subtitle, actions, tabs, toolbar }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; tabs?: ReactNode; toolbar?: ReactNode }) {
  return (
    <header>
      {/* From md up the title row is locked at 72px so content starts at the same y on every page.
          On phones it grows instead: actions wrap under the title rather than squeezing it to "R…". */}
      <div className="flex flex-col gap-3 py-4 md:h-[var(--ph-title)] md:flex-row md:items-center md:justify-between md:gap-6 md:py-0" style={{ ['--ph-title' as string]: `${PAGE_HEADER_TITLE_H}px` }}>
        <div className="min-w-0 md:flex-1">
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-ink md:truncate md:text-[1.5rem]">{title}</h1>
          {subtitle && <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-[0.8125rem] text-ink-soft md:flex-nowrap md:overflow-hidden md:text-ellipsis md:whitespace-nowrap">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:flex-nowrap md:justify-end">{actions}</div>}
      </div>
      {/* The empty bar only exists to keep desktop pages aligned; phones drop it. */}
      <div className={cn('flex items-stretch gap-4 shadow-[inset_0_-1px_0_theme(colors.line)]', !tabs && !toolbar && 'max-md:hidden')} style={{ height: PAGE_HEADER_BAR_H }}>
        <div className="min-w-0 flex-1">{tabs}</div>
        {toolbar && <div className="flex shrink-0 items-center gap-2 pb-px">{toolbar}</div>}
      </div>
    </header>
  )
}

export function useCurrency() { return 'KES' }

export const chartColors = ['#15965F', '#F0A23A', '#D9734E', '#8E7CC3', '#4A9BA8', '#B7C26A', '#9A9DB2']
/** Axis ticks use ink-faint (≈6:1) instead of the old #A4A8BF (≈2.4:1), which washed out on office monitors. */
export const AXIS_TICK = '#5E6278'
export const axisProps = { tick: { fontSize: 11, fill: AXIS_TICK }, tickLine: false, axisLine: false } as const
export const gridProps = { stroke: '#ECECF4', strokeDasharray: '0', vertical: false } as const

export function useMemoRows<T>(rows: T[] | undefined) { return useMemo(() => rows ?? [], [rows]) }

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, ChevronDown, RotateCw } from 'lucide-react'
import type { CostMode, ProviderKey } from '@/api/types'
import { PRESETS, useFilters } from '@/lib/filters'
import { useCan, useSlug } from '@/lib/permissions'
import { PROVIDER_LABEL } from '@/lib/format'
import { Button, Input, Segmented, Select } from '@/components/ui'
import { cn } from '@/lib/cn'

export function FilterBar({ platforms = [], showCost = true }: { platforms?: ProviderKey[]; showCost?: boolean }) {
  const { filters, set } = useFilters()
  const can = useCan()
  const slug = useSlug()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  const [from, setFrom] = useState(filters.from)
  const [to, setTo] = useState(filters.to)

  const label = filters.range === 'custom' ? 'Custom' : `Last ${PRESETS.find((p) => p.key === filters.range)?.days ?? 30} days`
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div ref={ref} className="relative">
        <button onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} title={label}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-[0.8125rem] text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-surface-muted">
          <CalendarDays size={14} className="text-ink-faint" />
          {fmtRange(filters.from, filters.to)}
          <ChevronDown size={14} className={cn('text-ink-faint transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-line bg-white p-2 shadow-pop">
            {PRESETS.map((p) => (
              <button key={p.key} onClick={() => { setOpen(false); set({ range: p.key, from: undefined, to: undefined }) }}
                className={cn('flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[0.8125rem]', filters.range === p.key ? 'bg-brand-50 font-medium text-brand-600' : 'text-ink hover:bg-surface-muted')}>
                Last {p.days} days {filters.range === p.key && <Check size={14} />}
              </button>
            ))}
            <div className="my-2 h-px bg-line" />
            <p className="px-3 pb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-ink-faint">Custom range</p>
            <div className="flex items-center gap-1.5 px-2">
              <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8 flex-1 px-2 text-[0.75rem]" aria-label="From" />
              <span className="text-ink-faint">–</span>
              <Input type="date" value={to} min={from} max="2026-11-25" onChange={(e) => setTo(e.target.value)} className="h-8 flex-1 px-2 text-[0.75rem]" aria-label="To" />
            </div>
            <div className="mt-2 flex justify-end px-2 pb-1">
              <Button size="sm" variant="primary" disabled={!from || !to || from > to} onClick={() => { set({ range: 'custom', from, to }); setOpen(false) }}>Apply</Button>
            </div>
          </div>
        )}
      </div>
      {platforms.length > 1 && (
        <Select aria-label="Platform" value={filters.platform[0] ?? ''} onChange={(e) => set({ platform: e.target.value || undefined })} className="h-9 text-[0.8125rem]">
          <option value="">All platforms</option>
          {platforms.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}
        </Select>
      )}
      {showCost && can('cost.billed.view') && (
        <Segmented<CostMode> size="sm" value={filters.cost} onChange={(v) => set({ cost: v === 'billed' ? undefined : v })}
          options={[{ value: 'billed', label: 'Billed' }, { value: 'media', label: 'Media' }, { value: 'both', label: 'Both' }]} />
      )}
      <button onClick={() => qc.invalidateQueries({ queryKey: ['ws', slug] })} aria-label="Refresh data" title="Refresh data"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-ink-soft shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:text-ink"><RotateCw size={14} /></button>
    </div>
  )
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function fmtRange(from: string, to: string) {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return fy === ty ? `${MON[fm - 1]} ${fd} – ${MON[tm - 1]} ${td}, ${ty}` : `${MON[fm - 1]} ${fd}, ${fy} – ${MON[tm - 1]} ${td}, ${ty}`
}

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Check, MoreHorizontal, Search, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui'

/**
 * Chip filters: type to search, or pick a property and an operator ("Campaign spend is more than 30").
 * Each chip is one condition; all chips are ANDed. Filters run client-side on the rows already loaded.
 */
export type FieldType = 'text' | 'number' | 'enum'
export interface FilterField<T> { key: string; label: string; type: FieldType; get: (row: T) => unknown; options?: string[]; format?: (v: string) => string }
export type Op = 'contains' | 'not_contains' | 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'in' | 'not_in'
export interface FilterChip { id: string; field: string; op: Op; value?: string; value2?: string; values?: string[] }

export const OPS: Record<FieldType, { op: Op; label: string }[]> = {
  text: [{ op: 'contains', label: 'contains' }, { op: 'not_contains', label: 'does not contain' }, { op: 'equals', label: 'equals' }],
  number: [
    { op: 'gt', label: 'is more than' }, { op: 'lt', label: 'is less than' }, { op: 'between', label: 'is between' },
    { op: 'equals', label: 'equals' }, { op: 'not_equals', label: 'does not equal' }, { op: 'gte', label: 'is more than or equals' }, { op: 'lte', label: 'is less than or equals' },
  ],
  enum: [{ op: 'in', label: 'includes' }, { op: 'not_in', label: 'does not include' }],
}
const opLabel = (op: Op) => Object.values(OPS).flat().find((o) => o.op === op)?.label ?? op

function test<T>(row: T, c: FilterChip, fields: FilterField<T>[]): boolean {
  if (c.field === '*') {
    const q = (c.value ?? '').toLowerCase()
    return fields.some((f) => String(f.get(row) ?? '').toLowerCase().includes(q))
  }
  const f = fields.find((x) => x.key === c.field)
  if (!f) return true
  const raw = f.get(row)
  if (f.type === 'enum') {
    const hit = (c.values ?? []).includes(String(raw))
    return c.op === 'in' ? hit : !hit
  }
  if (f.type === 'number') {
    const n = Number(raw ?? NaN), a = Number(c.value), b = Number(c.value2)
    if (Number.isNaN(n)) return false
    switch (c.op) {
      case 'gt': return n > a
      case 'gte': return n >= a
      case 'lt': return n < a
      case 'lte': return n <= a
      case 'between': return n >= Math.min(a, b) && n <= Math.max(a, b)
      case 'equals': return n === a
      case 'not_equals': return n !== a
      default: return true
    }
  }
  const s = String(raw ?? '').toLowerCase(), v = (c.value ?? '').toLowerCase()
  if (c.op === 'contains') return s.includes(v)
  if (c.op === 'not_contains') return !s.includes(v)
  return s === v
}
export function applyChips<T>(rows: T[], chips: FilterChip[], fields: FilterField<T>[]) {
  return chips.length ? rows.filter((r) => chips.every((c) => test(r, c, fields))) : rows
}

function chipText<T>(c: FilterChip, fields: FilterField<T>[]) {
  if (c.field === '*') return { label: 'Search', op: 'for', value: `“${c.value}”` }
  const f = fields.find((x) => x.key === c.field)
  const fmt = f?.format ?? ((v: string) => v)
  const value = c.op === 'between' ? `${fmt(c.value ?? '')} and ${fmt(c.value2 ?? '')}`
    : c.values ? (c.values.length > 2 ? `${c.values.slice(0, 2).join(', ')} +${c.values.length - 2}` : c.values.join(', ')) : fmt(c.value ?? '')
  return { label: f?.label ?? c.field, op: opLabel(c.op), value }
}

function useOutside(ref: RefObject<HTMLElement | null>, onOut: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut() }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, onOut, active])
}

function ChipEditor<T>({ field, initial, onApply, onCancel }: { field: FilterField<T>; initial?: FilterChip; onApply: (c: Omit<FilterChip, 'id'>) => void; onCancel: () => void }) {
  const ops = OPS[field.type]
  const [op, setOp] = useState<Op>(initial?.op ?? ops[0].op)
  const [more, setMore] = useState(false)
  const [v1, setV1] = useState(initial?.value ?? '')
  const [v2, setV2] = useState(initial?.value2 ?? '')
  const [vals, setVals] = useState<string[]>(initial?.values ?? [])
  const [q, setQ] = useState('')
  const shown = more ? ops : ops.slice(0, 3)
  const valid = field.type === 'enum' ? vals.length > 0 : op === 'between' ? v1 !== '' && v2 !== '' : v1.trim() !== ''
  const apply = () => valid && onApply({ field: field.key, op, ...(field.type === 'enum' ? { values: vals } : { value: v1.trim(), value2: op === 'between' ? v2 : undefined }) })
  const input = 'h-8 rounded-lg border border-line bg-surface-muted px-2.5 text-[0.8125rem] outline-none focus:border-brand-500 focus:bg-white'
  return (
    <div className="w-[26.25rem] rounded-2xl bg-white p-4 shadow-pop" onKeyDown={(e) => { if (e.key === 'Enter') apply(); if (e.key === 'Escape') onCancel() }}>
      <p className="text-[0.875rem] font-semibold">{field.label}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {shown.map((o) => (
          <button key={o.op} type="button" onClick={() => setOp(o.op)}
            className={cn('rounded-full border px-3 py-1 text-[0.8125rem] transition-colors', op === o.op ? 'border-brand-100 bg-brand-50 text-brand-600' : 'border-line text-ink-soft hover:text-ink')}>{o.label}</button>
        ))}
        {ops.length > 3 && !more && <button type="button" onClick={() => setMore(true)} className="rounded-full border border-line px-2.5 py-1 text-ink-faint hover:text-ink" aria-label="More operators"><MoreHorizontal size={14} /></button>}
      </div>
      <div className="mt-3">
        {field.type === 'enum' ? (
          <div>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search values…" className={cn(input, 'w-full')} />
            <div className="mt-2 max-h-44 overflow-y-auto">
              {(field.options ?? []).filter((o) => o.toLowerCase().includes(q.toLowerCase())).map((o) => (
                <label key={o} className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-[0.8125rem] hover:bg-surface-sunken">
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded border', vals.includes(o) ? 'border-brand-500 bg-brand-500 text-white' : 'border-line')}>{vals.includes(o) && <Check size={11} />}</span>
                  <input type="checkbox" className="sr-only" checked={vals.includes(o)} onChange={() => setVals((s) => s.includes(o) ? s.filter((x) => x !== o) : [...s, o])} />
                  <span className={cn(vals.includes(o) && 'text-brand-600')}>{o}</span>
                </label>
              ))}
            </div>
          </div>
        ) : op === 'between' ? (
          <div className="flex items-center gap-2 text-[0.8125rem] text-ink-soft">
            <input autoFocus type="number" value={v1} onChange={(e) => setV1(e.target.value)} placeholder="from" className={cn(input, 'w-28')} />and
            <input type="number" value={v2} onChange={(e) => setV2(e.target.value)} placeholder="to" className={cn(input, 'w-28')} />
          </div>
        ) : (
          <input autoFocus type={field.type === 'number' ? 'number' : 'text'} value={v1} onChange={(e) => setV1(e.target.value)} placeholder="…enter value" className={cn(input, 'w-full')} />
        )}
      </div>
      <div className="mt-4 flex justify-end gap-1">
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button size="sm" variant={valid ? 'primary' : 'ghost'} disabled={!valid} onClick={apply}>Apply</Button>
      </div>
    </div>
  )
}

export function FilterChips<T>({ fields, chips, onChange, placeholder = 'Search or filter…' }: { fields: FilterField<T>[]; chips: FilterChip[]; onChange: (c: FilterChip[]) => void; placeholder?: string }) {
  const [text, setText] = useState('')
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState<{ field: string; chipId?: string } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const close = useMemo(() => () => { setMenu(false); setEditing(null) }, [])
  useOutside(ref, close, menu || !!editing)
  const matches = fields.filter((f) => f.label.toLowerCase().includes(text.toLowerCase()))
  const upsert = (c: Omit<FilterChip, 'id'>, id?: string) => {
    onChange(id ? chips.map((x) => (x.id === id ? { ...c, id } : x)) : [...chips, { ...c, id: `${c.field}-${Date.now()}` }])
    setEditing(null); setText('')
  }
  const search = () => { if (text.trim()) { upsert({ field: '*', op: 'contains', value: text.trim() }); setMenu(false) } }
  const editField = editing && fields.find((f) => f.key === editing.field)

  return (
    <div ref={ref} className="relative flex flex-1 flex-wrap items-center gap-2">
      {chips.map((c) => {
        const t = chipText(c, fields)
        const active = editing?.chipId === c.id
        return (
          <span key={c.id} className={cn('inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-[0.8125rem] transition-colors', active ? 'bg-brand-50 text-brand-600' : 'bg-surface-sunken text-ink')}>
            <button type="button" onClick={() => c.field !== '*' && setEditing({ field: c.field, chipId: c.id })} className="inline-flex items-center gap-1">
              <span>{t.label}</span><span className="text-brand-600">{t.op}</span><span className="max-w-[11.25rem] truncate font-medium">{t.value}</span>
            </button>
            <button type="button" onClick={() => onChange(chips.filter((x) => x.id !== c.id))} className="rounded-full p-0.5 text-ink-faint hover:bg-white hover:text-ink" aria-label={`Remove ${t.label} filter`}><X size={13} /></button>
          </span>
        )
      })}
      <div className="flex min-w-[11.25rem] flex-1 items-center gap-2">
        {chips.length === 0 && <Search size={15} className="text-ink-faint" />}
        <input value={text} onChange={(e) => { setText(e.target.value); setMenu(true) }} onFocus={() => { setMenu(true); setEditing(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') search(); if (e.key === 'Backspace' && !text && chips.length) onChange(chips.slice(0, -1)) }}
          placeholder={placeholder} className="bare-input h-8 w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-ink-faint" aria-label="Search or filter" />
      </div>
      {menu && !editing && (
        <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-2xl bg-white p-1.5 shadow-pop">
          {text.trim() && (
            <button type="button" onClick={search} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[0.8125rem] hover:bg-surface-sunken">
              <Search size={14} className="text-ink-faint" /> Search “<span className="font-medium">{text}</span>” in all columns
            </button>
          )}
          <p className="px-3 pb-1 pt-2 text-[0.6875rem] font-medium uppercase tracking-wider text-ink-faint">Filter by property</p>
          {matches.map((f) => (
            <button key={f.key} type="button" onClick={() => { setMenu(false); setEditing({ field: f.key }) }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[0.8125rem] hover:bg-surface-sunken">
              {f.label}<span className="font-mono text-[0.6875rem] text-ink-faint">{f.type === 'number' ? '#' : f.type === 'enum' ? 'A,B' : 'Aa'}</span>
            </button>
          ))}
          {!matches.length && !text.trim() && <p className="px-3 py-2 text-[0.8125rem] text-ink-faint">No properties</p>}
        </div>
      )}
      {editField && (
        <div className="absolute left-0 top-full z-30 mt-2">
          <ChipEditor key={editing?.chipId ?? editField.key} field={editField} initial={chips.find((c) => c.id === editing?.chipId)} onCancel={() => setEditing(null)} onApply={(c) => upsert(c, editing?.chipId)} />
        </div>
      )}
    </div>
  )
}

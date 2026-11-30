import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import type { CostMode, ProviderKey } from '@/api/types'

/** "Today" for the data: the mock ledger's latest complete day. */
export const DATA_TODAY = '2026-11-25'

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const PRESETS = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '180d', label: '180 days', days: 180 },
] as const

const Schema = z.object({
  range: z.enum(['7d', '30d', '90d', '180d', 'custom']).catch('30d'),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  cost: z.enum(['billed', 'media', 'both']).catch('billed'),
  platform: z.string().optional().catch(undefined),
})

export interface Filters {
  range: z.infer<typeof Schema>['range']
  from: string
  to: string
  cost: CostMode
  platform: ProviderKey[]
}

/** Global filters live in the URL so every view is shareable and Back works. */
export function useFilters() {
  const [sp, setSp] = useSearchParams()
  const filters: Filters = useMemo(() => {
    const p = Schema.parse(Object.fromEntries(sp.entries()))
    const preset = PRESETS.find((x) => x.key === p.range)
    const to = p.range === 'custom' && p.to ? p.to : DATA_TODAY
    const from = p.range === 'custom' && p.from ? p.from : addDays(to, -((preset?.days ?? 30) - 1))
    return { range: p.range, from, to, cost: p.cost, platform: p.platform ? (p.platform.split(',') as ProviderKey[]) : [] }
  }, [sp])

  const set = useCallback((patch: Partial<Record<'range' | 'from' | 'to' | 'cost' | 'platform', string | undefined>>) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === '') next.delete(k)
        else next.set(k, v)
      }
      return next
    }, { replace: true })
  }, [setSp])

  /** Query params to send to the metrics endpoint. */
  const query = useMemo(() => ({ from: filters.from, to: filters.to, cost: filters.cost, platform: filters.platform.length ? filters.platform : undefined }), [filters])
  return { filters, set, query }
}

/** Keep global filter params when navigating between tabs. */
export function useCarryParams() {
  const [sp] = useSearchParams()
  const keep = new URLSearchParams()
  for (const k of ['range', 'from', 'to', 'cost', 'platform']) { const v = sp.get(k); if (v) keep.set(k, v) }
  const s = keep.toString()
  return s ? `?${s}` : ''
}

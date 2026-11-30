import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CornerDownLeft, Loader2, Sparkles } from 'lucide-react'
import { api } from '@/api/client'
import { useCampaigns, useWorkspaces } from '@/api/hooks'
import type { MetricsResponse } from '@/api/types'
import { DATA_TODAY } from '@/lib/filters'
import { fmtMoney, fmtNum, HEALTH_LABEL, REASON_LABEL, pctChange } from '@/lib/format'
import { cn } from '@/lib/cn'

interface Item { id: string; label: string; hint?: string; run: () => void }

export function CommandPalette({ open, onClose, slug }: { open: boolean; onClose: () => void; slug?: string }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const [answer, setAnswer] = useState<{ q: string; text: string } | null>(null)
  const [asking, setAsking] = useState(false)
  const nav = useNavigate()
  const { data: workspaces } = useWorkspaces()
  const campaigns = useCampaigns(slug ?? '')

  useEffect(() => { if (open) { setQ(''); setIdx(0); setAnswer(null) } }, [open])

  const go = (to: string) => { onClose(); nav(to) }
  const items: Item[] = useMemo(() => {
    const list: Item[] = []
    if (slug) {
      const b = `/w/${slug}`
      list.push(
        { id: 'p-home', label: 'Overview', hint: 'Page', run: () => go(`${b}/home`) },
        { id: 'p-camp', label: 'Campaigns', hint: 'Page', run: () => go(`${b}/campaigns`) },
        { id: 'p-exec', label: 'Analytics · Executive', hint: 'Page', run: () => go(`${b}/analytics/executive`) },
        { id: 'p-paid', label: 'Analytics · Paid Media', hint: 'Page', run: () => go(`${b}/analytics/paid-media`) },
        { id: 'p-seo', label: 'Analytics · SEO & Web', hint: 'Page', run: () => go(`${b}/analytics/seo-web`) },
        { id: 'p-rep', label: 'Reports', hint: 'Page', run: () => go(`${b}/reports`) },
        { id: 'p-dh', label: 'DataHub', hint: 'Page', run: () => go(`${b}/datahub`) },
      )
      campaigns.data?.forEach((c) => list.push({ id: `c-${c.id}`, label: c.name, hint: 'Campaign', run: () => go(`${b}/campaigns?campaign=${c.id}`) }))
    }
    workspaces?.forEach((w) => list.push({ id: `w-${w.slug}`, label: w.name, hint: 'Workspace', run: () => go(`/w/${w.slug}/home`) }))
    list.push({ id: 's', label: 'Settings', hint: 'Page', run: () => go('/settings') })
    const s = q.trim().toLowerCase()
    return s ? list.filter((i) => i.label.toLowerCase().includes(s)) : list.slice(0, 9)
  }, [q, slug, workspaces, campaigns.data])

  async function ask() {
    if (!slug || !q.trim()) return
    setAsking(true)
    try {
      const from = new Date(Date.parse(`${DATA_TODAY}T00:00:00Z`) - 29 * 864e5).toISOString().slice(0, 10)
      const m = await api.get<MetricsResponse>(`/workspaces/${slug}/metrics`, { metrics: ['spend', 'clicks', 'conversions', 'impressions'], dimensions: ['campaign'], from, to: DATA_TODAY })
      const top = m.rows[0]
      const topName = campaigns.data?.find((c) => c.id === top?.campaign)?.name
      const dClicks = pctChange(m.totals.clicks, m.previousTotals.clicks)
      const bad = m.coverage.accounts.filter((a) => a.state !== 'ok')
      const text = m.rows.length
        ? `Over the last 30 days this workspace spent ${fmtMoney(m.totals.spend, 'KES', { compact: true })} across ${m.rows.length} campaigns, for ${fmtNum(m.totals.clicks)} clicks${dClicks !== undefined ? ` (${dClicks >= 0 ? '+' : ''}${dClicks.toFixed(0)}% vs the previous 30 days)` : ''} and ${fmtNum(m.totals.conversions)} conversions. ${topName ? `${topName} took the most spend (${fmtMoney(top.spend, 'KES', { compact: true })}).` : ''}${bad.length ? ` Note: data is ${HEALTH_LABEL[m.coverage.health].toLowerCase()} — ${bad.map((a) => `${a.name}: ${REASON_LABEL[a.reason ?? ''] ?? a.state}`).join('; ')}.` : ''}`
        : 'There is no reconciled data for this workspace yet. Connect a source in DataHub first.'
      setAnswer({ q, text })
    } catch {
      setAnswer({ q, text: "I couldn't reach the data right now. Try again in a moment." })
    } finally { setAsking(false) }
  }

  if (!open) return null
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, items.length)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); if (idx < items.length && items[idx]) items[idx].run(); else ask() }
    if (e.key === 'Escape') onClose()
  }
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search or ask Admind">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-panel bg-white shadow-sheet">
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); setAnswer(null) }} onKeyDown={onKey}
          placeholder={slug ? 'Jump to a page, campaign or workspace — or ask a question' : 'Jump to a workspace or page'}
          className="h-12 w-full border-b border-line px-4 text-sm outline-none" />
        {answer ? (
          <div className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700"><Sparkles size={13} /> Ask Admind</p>
            <p className="mt-1 text-xs text-ink-faint">“{answer.q}”</p>
            <p className="mt-2 text-sm leading-relaxed">{answer.text}</p>
            <p className="mt-3 text-[0.6875rem] text-ink-faint">Answers read the reconciled ledger only. Actions (set targets, exports) stay in the app.</p>
          </div>
        ) : (
          <ul className="max-h-80 overflow-y-auto p-1.5">
            {items.map((it, i) => (
              <li key={it.id}>
                <button onMouseEnter={() => setIdx(i)} onClick={it.run} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm', i === idx && 'bg-surface-sunken')}>
                  <ArrowRight size={14} className="text-ink-faint" />{it.label}
                  {it.hint && <span className="ml-auto text-xs text-ink-faint">{it.hint}</span>}
                </button>
              </li>
            ))}
            {slug && q.trim() && (
              <li>
                <button onMouseEnter={() => setIdx(items.length)} onClick={ask} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm', idx === items.length && 'bg-brand-50')}>
                  {asking ? <Loader2 size={14} className="animate-spin text-brand-600" /> : <Sparkles size={14} className="text-brand-600" />}
                  Ask Admind: <span className="truncate font-medium">{q}</span>
                  <CornerDownLeft size={12} className="ml-auto text-ink-faint" />
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}

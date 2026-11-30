import { Link } from 'react-router-dom'
import type { Pacing } from '@/api/types'
import { EMPTY, METRIC_LABEL, barPct, fmtMetric, isNum } from '@/lib/format'
import { cn } from '@/lib/cn'
import { EmptyState } from '@/components/states'

type Tone = 'bad' | 'warn' | 'good' | 'none'
/** No usable target or pace → 'none' (neutral), never a coloured verdict. */
const tone = (p: Pacing): Tone => (!isNum(p.target) || p.target <= 0 || !isNum(p.pace) ? 'none' : p.pace < 0.8 ? 'bad' : p.pace > 1.2 ? 'warn' : 'good')
const barColor: Record<Tone, string> = { bad: 'bg-bad-500', warn: 'bg-warn-500', good: 'bg-good-500', none: 'bg-transparent' }
const textColor: Record<Tone, string> = { bad: 'text-bad-700', warn: 'text-warn-700', good: 'text-good-700', none: 'text-ink-faint' }

/** Targets vs actual-to-date. The marker shows where delivery should be today. */
export function PacingList({ items, slug, compact }: { items: Pacing[]; slug: string; compact?: boolean }) {
  if (!items.length) return <EmptyState compact title="No targets set" body="Set targets on a campaign to get pacing and risk alerts. No target means no alert." />
  return (
    <ul className="divide-y divide-line">
      {items.map((p) => {
        const t = tone(p)
        // barPct returns 0 for 0/NaN/Infinity or a missing target, so an empty campaign shows a grey track, not a full bar.
        const actualPct = barPct(p.actualToDate, p.target)
        const expectedPct = barPct(p.expectedToDate, p.target)
        const showMarker = t !== 'none' && expectedPct > 0
        return (
          <li key={p.targetId} className={cn('px-5', compact ? 'py-2.5' : 'py-3.5')}>
            <div className="flex items-baseline justify-between gap-3">
              <Link to={`/w/${slug}/campaigns?campaign=${p.campaignId}`} className="truncate text-[0.8125rem] font-medium hover:text-brand-600">{p.campaignName}</Link>
              <span className={cn('tabular shrink-0 text-[0.8125rem] font-semibold', textColor[t])}>{t === 'none' ? EMPTY : `${Math.round(p.pace * 100)}% of pace`}</span>
            </div>
            <div className="relative mt-2 h-2 rounded-full bg-surface-sunken">
              {actualPct > 0 && <div className={cn('h-2 rounded-full', barColor[t])} style={{ width: `${Math.max(actualPct, 1.5)}%` }} />}
              {showMarker && <div className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: `${expectedPct}%` }} title="Expected by today" />}
            </div>
            <p className="tabular mt-1.5 text-xs text-ink-soft">
              {t === 'none' ? `No usable target for ${METRIC_LABEL[p.metric]?.toLowerCase() ?? 'this metric'} yet · ${p.periodLabel}` : <>{fmtMetric(p.metric, p.actualToDate, 'USD', false)} of {fmtMetric(p.metric, p.target, 'USD', false)} {METRIC_LABEL[p.metric].toLowerCase()} · expected {fmtMetric(p.metric, p.expectedToDate, 'USD', false)} by now · {p.periodLabel}</>}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

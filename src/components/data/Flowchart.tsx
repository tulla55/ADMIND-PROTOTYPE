import { Link } from 'react-router-dom'
import type { Alert, Campaign, Coverage, Pacing } from '@/api/types'
import { cn } from '@/lib/cn'
import { fmtDate, isNum, PROVIDER_LABEL } from '@/lib/format'
import { DATA_TODAY } from '@/lib/filters'
import { ProviderDot } from './index'

/**
 * The media flowchart: the agency's planning grid, with what actually ran drawn on top.
 * One row per flight. The pale bar is the plan, the ink fill is delivery up to the last
 * complete day, hatching is time an account couldn't report, and the yellow rule is today.
 */
const DAY = 86_400_000
const toMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
const mondayOf = (ms: number) => { const d = new Date(ms); const wd = (d.getUTCDay() + 6) % 7; return ms - wd * DAY }

export function Flowchart({ slug, campaigns, pacing, alerts, coverage, weeksBack = 8, weeksAhead = 4 }: {
  slug: string; campaigns: Campaign[]; pacing: Pacing[]; alerts: Alert[]; coverage?: Coverage; weeksBack?: number; weeksAhead?: number
}) {
  const today = toMs(DATA_TODAY)
  const start = mondayOf(today) - weeksBack * 7 * DAY
  const end = mondayOf(today) + (weeksAhead + 1) * 7 * DAY
  const span = end - start
  const x = (ms: number) => `${(Math.min(Math.max(ms, start), end) - start) / span * 100}%`
  const w = (a: number, b: number) => `${Math.max(0, Math.min(b, end) - Math.max(a, start)) / span * 100}%`
  const weeks = Array.from({ length: weeksBack + weeksAhead + 1 }, (_, i) => start + i * 7 * DAY)

  const rows = campaigns
    .filter((c) => toMs(c.start) < end && (!c.end || toMs(c.end) >= start))
    .sort((a, b) => toMs(a.start) - toMs(b.start))

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[47.5rem]">
        {/* week ruler */}
        <div className="grid grid-cols-[minmax(12.5rem,16.25rem)_1fr_10rem] border-b border-ink/70 pb-1.5 text-[0.75rem] text-ink-soft">
          <span>Flight</span>
          <div className="relative h-5">
            {weeks.map((wk) => (
              <span key={wk} className="absolute top-0 whitespace-nowrap border-l border-ink/40 pl-1 leading-5" style={{ left: x(wk) }}>{fmtDate(new Date(wk).toISOString().slice(0, 10))}</span>
            ))}
          </div>
          <span className="text-right">Against plan</span>
        </div>

        <div className="relative">
          {rows.map((c) => {
            const p = pacing.find((q) => q.campaignId === c.id)
            const acct = coverage?.accounts.find((a) => a.name === c.accountName)
            const stopAlert = alerts.find((a) => a.campaignId === c.id && a.kind === 'anomaly')
            const cStart = toMs(c.start)
            const cEnd = c.end ? toMs(c.end) : end
            const reportingEnd = acct && (acct.state === 'error' || acct.state === 'stale') && acct.lastSuccessAt ? toMs(acct.lastSuccessAt) : today
            const deliveredEnd = Math.min(stopAlert ? toMs(stopAlert.raisedAt) - DAY : reportingEnd, today, cEnd)
            const noData = acct?.state === 'no_data'
            const verdict = stopAlert ? { text: 'Stopped delivering', tone: 'bad' }
              : acct?.state === 'error' ? { text: `No data since ${fmtDate(acct.lastSuccessAt)}`, tone: 'bad' }
              : noData ? { text: 'No delivery reported', tone: 'faint' }
              : c.status === 'ended' ? { text: 'Ended', tone: 'faint' }
              : p && isNum(p.pace) && p.target > 0 ? { text: `${Math.round(p.pace * 100)}% of pace`, tone: p.pace < 0.8 ? 'bad' : p.pace > 1.2 ? 'warn' : 'good' }
              : { text: 'No target set', tone: 'faint' }
            return (
              <Link key={c.id} to={`/w/${slug}/campaigns?campaign=${c.id}`}
                className="group grid grid-cols-[minmax(12.5rem,16.25rem)_1fr_10rem] items-center border-b border-line py-2.5 hover:bg-white focus-visible:bg-white">
                <span className="min-w-0 pr-3">
                  <span className="block truncate text-[0.875rem] font-medium text-ink group-hover:underline">{c.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[0.75rem] text-ink-soft"><ProviderDot provider={c.provider} />{PROVIDER_LABEL[c.provider]}</span>
                </span>
                <span className="relative block h-6">
                  {weeks.map((wk) => <span key={wk} className="absolute inset-y-0 w-px bg-line" style={{ left: x(wk) }} />)}
                  {/* planned span */}
                  <span className={cn('absolute inset-y-1 rounded-full', c.status === 'ended' ? 'bg-surface-sunken' : 'bg-brand-100/70')}
                    style={{ left: x(cStart), width: w(cStart, cEnd) }} />
                  {/* delivered */}
                  {!noData && deliveredEnd > cStart && (
                    <span className={cn('absolute inset-y-1 rounded-l-full', stopAlert ? 'bg-bad-500' : 'bg-brand-500')}
                      style={{ left: x(cStart), width: w(cStart, deliveredEnd + DAY) }} />
                  )}
                  {/* couldn't report */}
                  {!noData && deliveredEnd < Math.min(today, cEnd) && !stopAlert && (
                    <span className="hatch absolute inset-y-1" style={{ left: x(deliveredEnd + DAY), width: w(deliveredEnd + DAY, Math.min(today, cEnd) + DAY) }} />
                  )}
                  {noData && <span className="hatch absolute inset-y-1" style={{ left: x(cStart), width: w(cStart, Math.min(today, cEnd) + DAY) }} />}
                  {/* today */}
                  <span className="absolute -inset-y-2.5 w-[3px] -translate-x-1/2 bg-marker" style={{ left: x(today + DAY) }} />
                </span>
                <span className={cn('pl-4 text-right text-[0.8125rem] font-semibold leading-snug', { bad: 'text-bad-700', warn: 'text-warn-700', good: 'text-good-700', faint: 'font-normal text-ink-faint' }[verdict.tone])}>{verdict.text}</span>
              </Link>
            )
          })}
        </div>

        {/* key */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[0.75rem] text-ink-soft">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-brand-100" />Planned flight</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-brand-500" />Delivered</span>
          <span className="inline-flex items-center gap-1.5"><span className="hatch h-2.5 w-5" />Account not reporting</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[3px] bg-marker" />Last complete day, {fmtDate(DATA_TODAY)}</span>
        </div>
      </div>
    </div>
  )
}

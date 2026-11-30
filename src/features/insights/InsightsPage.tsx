import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { ArrowRight, Bookmark, BellRing, CalendarDays, Database, Gauge, Layers, MousePointerClick, Plus, Table2, Target, TrendingUp, Wallet, X, Zap } from 'lucide-react'
import { useAlerts, useCampaigns, useMetrics } from '@/api/hooks'
import type { Alert, Campaign, MetricRow } from '@/api/types'
import { useFilters, useCarryParams, PRESETS, addDays } from '@/lib/filters'
import { useCan, useSlug } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { PROVIDER_CHART, PROVIDER_LABEL, fmtDate, fmtMoney, fmtNum } from '@/lib/format'
import { Card, Skeleton } from '@/components/ui'
import { AXIS_TICK, PageHeader } from '@/components/data'
import { NoAccess } from '@/components/states'

type Tag = 'Pacing' | 'Delivery' | 'Efficiency' | 'Spend' | 'Platforms' | 'Data health' | 'Growth'
interface InsightCard {
  id: string; tag: Tag; icon: ReactNode; title: ReactNode; body: ReactNode; link?: { label: string; to: string }
  chartLabel?: string; chart?: ReactNode; severity?: 'bad' | 'warn' | 'good' | 'info'
}
const TAG_ICON: Record<Tag, ReactNode> = {
  Pacing: <Gauge size={13} />, Delivery: <Zap size={13} />, Efficiency: <Target size={13} />, Spend: <Wallet size={13} />,
  Platforms: <Layers size={13} />, 'Data health': <Database size={13} />, Growth: <TrendingUp size={13} />,
}
const ALL_TAGS: Tag[] = ['Pacing', 'Delivery', 'Efficiency', 'Spend', 'Growth', 'Platforms', 'Data health']
const BM_KEY = (slug: string) => `admind.bookmarks.${slug}`
const B = ({ children }: { children: ReactNode }) => <span className="font-medium text-brand-600">{children}</span>

function Spark({ data, keys, colors = ['#15965F', '#8E95B8'] }: { data: Record<string, number | string>[]; keys: string[]; colors?: string[] }) {
  // An all-zero series is not a trend. Draw a neutral dashed track with a label instead of a green line on the floor.
  const empty = !data.length || data.every((d) => keys.every((k) => !Number(d[k])))
  if (empty) {
    return (
      <div className="flex h-[110px] flex-col justify-center gap-2 px-1">
        <div className="h-px w-full border-t-2 border-dashed border-line" />
        <p className="text-center text-[0.75rem] font-medium text-ink-faint">No {keys[0]?.toLowerCase() ?? 'activity'} recorded in this period</p>
      </div>
    )
  }
  return (
    <ResponsiveContainer width="100%" height={110}>
      <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS_TICK }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={30} />
        <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 12px 30px -12px rgba(34,37,63,.25)', fontSize: 12 }} formatter={(v) => fmtNum(Number(v))} />
        {keys.map((k, i) => <Line key={k} type="monotone" dataKey={k} stroke={colors[i]} strokeWidth={i === 0 ? 2 : 1.5} dot={false} />)}
      </LineChart>
    </ResponsiveContainer>
  )
}
function Bars({ data }: { data: { label: string; value: number; color?: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={110}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barCategoryGap="30%">
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS_TICK }} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: '#F2F2F8' }} contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 12px 30px -12px rgba(34,37,63,.25)', fontSize: 12 }} formatter={(v) => fmtNum(Number(v))} />
        <Bar dataKey="value" radius={[6, 6, 6, 6]} fill="#15965F">
          {data.map((d, i) => <Cell key={i} fill={d.color ?? (i === data.length - 1 ? '#15965F' : '#C9CCDB')} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function buildInsights(ctx: {
  slug: string; carry: string; alerts: Alert[]; camps: Map<string, Campaign>; cur: MetricRow[]; prev: MetricRow[]; daily: MetricRow[]; prevDaily: MetricRow[]; platforms: MetricRow[]
}): InsightCard[] {
  const { slug, carry, alerts, camps, cur, prev, daily, prevDaily, platforms } = ctx
  const name = (id?: string) => camps.get(id ?? '')?.name ?? id ?? 'Campaign'
  const seriesFor = (rows: MetricRow[], id: string, k: 'impressions' | 'clicks' | 'spend') => rows.filter((r) => r.campaign === id).map((r) => ({ date: r.date!, v: r[k] ?? 0 }))
  const campLink = (id: string) => ({ label: 'View campaign', to: `/w/${slug}/campaigns${carry}${carry ? '&' : '?'}campaign=${id}` })
  const out: InsightCard[] = []

  for (const a of alerts.filter((x) => x.state === 'raised')) {
    if (a.kind === 'anomaly' && a.campaignId) {
      const s = seriesFor(daily, a.campaignId, 'impressions')
      out.push({ id: a.id, tag: 'Delivery', icon: TAG_ICON.Delivery, severity: 'bad', title: 'Fix or stop a campaign that is not delivering', body: <>{a.title}. {a.detail}</>, link: campLink(a.campaignId), chartLabel: 'Impressions · period overview', chart: <Spark data={s.map((p) => ({ label: fmtDate(p.date, { day: 'numeric', month: 'short' }), Impressions: p.v }))} keys={['Impressions']} /> })
    } else if (a.kind === 'pacing' && a.campaignId) {
      const s = seriesFor(daily, a.campaignId, 'clicks')
      out.push({ id: a.id, tag: 'Pacing', icon: TAG_ICON.Pacing, severity: 'warn', title: a.title, body: a.detail, link: campLink(a.campaignId), chartLabel: 'Clicks · period overview', chart: <Spark data={s.map((p) => ({ label: fmtDate(p.date, { day: 'numeric', month: 'short' }), Clicks: p.v }))} keys={['Clicks']} /> })
    } else if (a.kind === 'data') {
      out.push({ id: a.id, tag: 'Data health', icon: TAG_ICON['Data health'], severity: 'bad', title: a.title, body: <>{a.detail} Numbers from this account are left out of every chart until it syncs again.</>, link: { label: 'Open DataHub', to: `/w/${slug}/datahub` } })
    }
  }

  const withRes = cur.map((r) => ({ id: r.campaign!, spend: r.spend ?? 0, res: (r.leads ?? 0) + (r.conversions ?? 0) + (r.installs ?? 0), clicks: r.clicks ?? 0 })).filter((r) => r.spend > 0)
  const totalSpend = withRes.reduce((s, r) => s + r.spend, 0)
  const resRows = withRes.filter((r) => r.res > 0)
  if (resRows.length >= 2) {
    const avg = resRows.reduce((s, r) => s + r.spend, 0) / resRows.reduce((s, r) => s + r.res, 0)
    const best = [...resRows].sort((a, b) => a.spend / a.res - b.spend / b.res)[0]
    const bestCpa = best.spend / best.res
    out.push({
      id: `eff-${best.id}`, tag: 'Efficiency', icon: TAG_ICON.Efficiency, severity: 'good', title: <>Your cheapest results come from <B>{name(best.id)}</B></>,
      body: <>It delivered {fmtNum(best.res)} results at <b>{fmtMoney(bestCpa, 'KES')}</b> each, {Math.round((1 - bestCpa / avg) * 100)}% below the workspace average of {fmtMoney(avg, 'KES')}. Consider moving budget here from the most expensive campaign.</>,
      link: campLink(best.id), chartLabel: 'Cost per result · average vs best',
      chart: <Bars data={[{ label: 'Average', value: Math.round(avg) }, { label: 'This campaign', value: Math.round(bestCpa) }]} />,
    })
  }
  if (withRes.length >= 3 && totalSpend > 0) {
    const top = [...withRes].sort((a, b) => b.spend - a.spend).slice(0, 3)
    const share = top[0].spend / totalSpend
    out.push({
      id: `spend-${top[0].id}`, tag: 'Spend', icon: TAG_ICON.Spend, severity: share > 0.5 ? 'warn' : 'info',
      title: <><B>{Math.round(share * 100)}%</B> of spend went to one campaign</>,
      body: <>{name(top[0].id)} took {fmtMoney(top[0].spend, 'KES')} of {fmtMoney(totalSpend, 'KES')} this period. {share > 0.5 ? 'Check it is earning that share.' : 'Spend is reasonably spread.'}</>,
      link: { label: 'Open in report builder', to: `/w/${slug}/reports/builder?type=paid_media` },
      chartLabel: 'Top campaigns by spend',
      chart: (
        <table className="w-full overflow-hidden rounded-xl text-[0.75rem] ring-1 ring-line">
          <thead><tr className="bg-surface-muted text-ink-faint"><th className="px-3 py-2 text-left font-medium">Campaign</th><th className="px-3 py-2 text-right font-medium">Spend</th><th className="px-3 py-2 text-right font-medium">Share</th></tr></thead>
          <tbody>{top.map((t) => <tr key={t.id} className="border-t border-line"><td className="max-w-[10rem] truncate px-3 py-2">{name(t.id)}</td><td className="tabular px-3 py-2 text-right font-medium">{fmtMoney(t.spend, 'KES', { compact: true })}</td><td className="tabular px-3 py-2 text-right">{Math.round((t.spend / totalSpend) * 100)}%</td></tr>)}</tbody>
        </table>
      ),
    })
  }
  const prevBy = new Map(prev.map((r) => [r.campaign, r.clicks ?? 0]))
  const movers = cur.map((r) => ({ id: r.campaign!, now: r.clicks ?? 0, before: prevBy.get(r.campaign) ?? 0 })).filter((m) => m.before > 50 && m.now > 0)
    .map((m) => ({ ...m, pct: ((m.now - m.before) / m.before) * 100 })).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
  if (movers[0] && Math.abs(movers[0].pct) >= 10) {
    const m = movers[0]
    const curS = seriesFor(daily, m.id, 'clicks'), prevS = seriesFor(prevDaily, m.id, 'clicks')
    const up = m.pct > 0
    out.push({
      id: `move-${m.id}`, tag: 'Growth', icon: <MousePointerClick size={13} />, severity: up ? 'good' : 'warn',
      title: <>Clicks on <B>{name(m.id)}</B> {up ? 'increased' : 'decreased'} {Math.abs(Math.round(m.pct))}%</>,
      body: <>{fmtNum(m.now)} clicks this period against {fmtNum(m.before)} in the period before. {up ? 'Worth checking whether leads rose with them.' : 'Check creative fatigue, budget and approvals.'}</>,
      link: campLink(m.id), chartLabel: 'Clicks · this vs previous period',
      chart: <Spark data={curS.map((p, i) => ({ label: fmtDate(p.date, { day: 'numeric', month: 'short' }), Current: p.v, Previous: prevS[i]?.v ?? 0 }))} keys={['Current', 'Previous']} />,
    })
  }
  const plat = platforms.filter((p) => (p.clicks ?? 0) > 0)
  if (plat.length >= 2) {
    const tot = plat.reduce((s, p) => s + (p.clicks ?? 0), 0)
    const lead = [...plat].sort((a, b) => (b.clicks ?? 0) - (a.clicks ?? 0))[0]
    const cpc = (p: MetricRow) => ((p.spend ?? 0) / (p.clicks || 1))
    out.push({
      id: 'platforms', tag: 'Platforms', icon: TAG_ICON.Platforms, severity: 'info',
      title: <><B>{PROVIDER_LABEL[lead.platform as keyof typeof PROVIDER_LABEL]}</B> drove {Math.round(((lead.clicks ?? 0) / tot) * 100)}% of clicks</>,
      body: <>Cost per click: {plat.map((p) => `${PROVIDER_LABEL[p.platform as keyof typeof PROVIDER_LABEL]} ${fmtMoney(cpc(p), 'KES')}`).join(' · ')}.</>,
      link: { label: 'Cross channel report', to: `/w/${slug}/reports/builder?type=cross_channel` }, chartLabel: 'Clicks by platform',
      chart: <Bars data={plat.map((p) => ({ label: PROVIDER_LABEL[p.platform as keyof typeof PROVIDER_LABEL], value: p.clicks ?? 0, color: PROVIDER_CHART[p.platform as keyof typeof PROVIDER_CHART] }))} />,
    })
  }
  return out
}

export default function InsightsPage() {
  const slug = useSlug()
  const can = useCan()
  const carry = useCarryParams()
  const { filters, set, query } = useFilters()
  const span = Math.round((Date.parse(filters.to) - Date.parse(filters.from)) / 86_400_000) + 1
  const prevQuery = { ...query, from: addDays(filters.from, -span), to: addDays(filters.from, -1) }
  const base = ['spend', 'clicks', 'impressions', 'leads', 'conversions', 'installs'] as const
  const alerts = useAlerts(slug)
  const camps = useCampaigns(slug)
  const cur = useMetrics(slug, { ...query, metrics: [...base], dimensions: ['campaign'] })
  const prev = useMetrics(slug, { ...prevQuery, metrics: ['clicks'], dimensions: ['campaign'] })
  const daily = useMetrics(slug, { ...query, metrics: ['impressions', 'clicks'], dimensions: ['campaign', 'date'] })
  const prevDaily = useMetrics(slug, { ...prevQuery, metrics: ['clicks'], dimensions: ['campaign', 'date'] })
  const platforms = useMetrics(slug, { ...query, metrics: ['clicks', 'spend'], dimensions: ['platform'] })
  const [tags, setTags] = useState<Tag[]>([])
  const [show, setShow] = useState<'all' | 'bookmarked'>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [bm, setBm] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(BM_KEY(slug)) ?? '[]') } catch { return [] } })
  const toggleBm = (id: string) => setBm((s) => { const n = s.includes(id) ? s.filter((x) => x !== id) : [...s, id]; try { localStorage.setItem(BM_KEY(slug), JSON.stringify(n)) } catch { /* ignore */ } return n })
  const loading = [alerts, camps, cur, prev, daily, prevDaily, platforms].some((q) => q.isPending)
  const cards = useMemo(() => loading ? [] : buildInsights({
    slug, carry, alerts: alerts.data ?? [], camps: new Map((camps.data ?? []).map((c) => [c.id, c])),
    cur: cur.data?.rows ?? [], prev: prev.data?.rows ?? [], daily: daily.data?.rows ?? [], prevDaily: prevDaily.data?.rows ?? [], platforms: platforms.data?.rows ?? [],
  }), [loading, slug, carry, alerts.data, camps.data, cur.data, prev.data, daily.data, prevDaily.data, platforms.data])
  if (!can('analytics.insights.view')) return <NoAccess />
  const visible = cards.filter((c) => (!tags.length || tags.includes(c.tag)) && (show === 'all' || bm.includes(c.id)))

  const tagCounts = ALL_TAGS.map((t) => ({ t, n: cards.filter((c) => c.tag === t).length })).filter((x) => x.n > 0)
  const needAction = cards.filter((c) => c.severity === 'bad' || c.severity === 'warn').length

  return (
    <div className="space-y-5">
      <PageHeader title="Insights" subtitle="Automatic findings from this workspace's campaigns, refreshed whenever data syncs"
        actions={
          <div className="flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-[0.8125rem] text-ink-soft">
            <CalendarDays size={14} className="text-ink-faint" /> Insights for
            <select value={filters.range} onChange={(e) => set({ range: e.target.value, from: undefined, to: undefined })} className="cursor-pointer bg-transparent font-medium text-ink outline-none">
              {PRESETS.map((p) => <option key={p.key} value={p.key}>last {p.label}</option>)}
            </select>
          </div>
        }
        tabs={
          <div className="flex h-full items-center gap-2">
            <span className="text-[0.8125rem] text-ink-soft">Tags</span>
            {tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-2.5 pr-1.5 text-[0.75rem] font-medium text-brand-700">
                {t}<button onClick={() => setTags((s) => s.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-white" aria-label={`Remove ${t}`}><X size={12} /></button>
              </span>
            ))}
            <div className="relative">
              <button onClick={() => setAddOpen((v) => !v)} className="flex h-7 items-center gap-1 rounded-full border border-dashed border-line px-2.5 text-[0.75rem] text-ink-soft hover:border-brand-200 hover:text-brand-600" aria-label="Add tag"><Plus size={13} />{tags.length ? '' : 'Add tag'}</button>
              {addOpen && (
                <div className="absolute left-0 z-20 mt-1 w-48 rounded-2xl bg-white p-1.5 shadow-pop" onMouseLeave={() => setAddOpen(false)}>
                  {ALL_TAGS.filter((t) => !tags.includes(t)).map((t) => (
                    <button key={t} onClick={() => { setTags((s) => [...s, t]); setAddOpen(false) }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[0.8125rem] hover:bg-surface-sunken">{TAG_ICON[t]}{t}<span className="tabular ml-auto text-[0.6875rem] text-ink-faint">{cards.filter((c) => c.tag === t).length}</span></button>
                  ))}
                </div>
              )}
            </div>
          </div>
        }
        toolbar={
          <label className="flex items-center gap-2 text-[0.8125rem] text-ink-soft">
            Show
            <select value={show} onChange={(e) => setShow(e.target.value as 'all' | 'bookmarked')} className="h-8 cursor-pointer rounded-xl border border-line bg-white px-3 font-medium text-ink outline-none">
              <option value="all">All insights</option><option value="bookmarked">Bookmarked</option>
            </select>
          </label>
        } />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
      {loading ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Card key={i} className="p-6"><Skeleton className="h-4 w-40" /><Skeleton className="mt-4 h-20 w-full" /></Card>)}</div>
      ) : !visible.length ? (
        <Card className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600"><Zap size={18} /></span>
          <p className="text-[0.875rem] font-medium">{show === 'bookmarked' ? 'No bookmarked insights' : 'Nothing stands out'}</p>
          <p className="max-w-md text-[0.8125rem] text-ink-soft">{show === 'bookmarked' ? 'Bookmark an insight to keep it here.' : 'Insights appear when a campaign moves, a target slips or an account stops syncing.'}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {visible.map((c) => (
            <Card key={c.id} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-6 py-3">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', c.severity === 'bad' ? 'bg-bad-50 text-bad-700' : c.severity === 'warn' ? 'bg-warn-50 text-warn-700' : c.severity === 'good' ? 'bg-good-50 text-good-700' : 'bg-brand-50 text-brand-600')}>{c.icon}</span>
                <span className="text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ink-soft">{c.tag}</span>
                <button onClick={() => toggleBm(c.id)} className={cn('ml-auto rounded-full p-1.5 hover:bg-surface-sunken', bm.includes(c.id) ? 'text-brand-500' : 'text-ink-faint')} aria-label={bm.includes(c.id) ? 'Remove bookmark' : 'Bookmark'}>
                  <Bookmark size={15} fill={bm.includes(c.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className={cn('grid gap-6 px-6 py-5', c.chart && 'md:grid-cols-[1fr_minmax(16.25rem,26.25rem)]')}>
                <div>
                  <h3 className="text-[1rem] font-semibold leading-snug">{c.title}</h3>
                  <p className="mt-1.5 max-w-2xl text-[0.8125rem] leading-relaxed text-ink-soft">{c.body}</p>
                  {c.link && <Link to={c.link.to} className="mt-3 inline-block text-[0.8125rem] font-medium text-brand-600 hover:text-brand-700">{c.link.label}</Link>}
                </div>
                {c.chart && (
                  <div>
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-ink-soft">{c.chartLabel}</p>
                    <div className="mt-1">{c.chart}</div>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      </div>

      {/* Summary rail: gives the feed context on wide screens instead of leaving the right half empty. */}
      <aside className="space-y-4 xl:sticky xl:top-4" aria-label="Insights summary">
        <Card className="p-5">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-mid">This period</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface-muted px-3 py-2.5"><p className="tabular text-[1.5rem] font-semibold leading-none">{loading ? '–' : cards.length}</p><p className="mt-1 text-[0.75rem] text-ink-soft">Findings</p></div>
            <div className={cn('rounded-xl px-3 py-2.5', needAction ? 'bg-warn-50' : 'bg-surface-muted')}><p className={cn('tabular text-[1.5rem] font-semibold leading-none', needAction ? 'text-warn-700' : '')}>{loading ? '–' : needAction}</p><p className="mt-1 text-[0.75rem] text-ink-soft">Need action</p></div>
          </div>
          <p className="mt-4 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-mid">By tag</p>
          <ul className="mt-2 space-y-0.5">
            {loading ? [0, 1, 2].map((i) => <li key={i}><Skeleton className="my-1 h-6 w-full" /></li>) : tagCounts.map(({ t, n }) => {
              const on = tags.includes(t)
              return (
                <li key={t}>
                  <button onClick={() => setTags((s) => (on ? s.filter((x) => x !== t) : [...s, t]))} aria-pressed={on}
                    className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition-colors', on ? 'bg-brand-50 font-medium text-brand-700' : 'text-ink-mid hover:bg-surface-sunken')}>
                    <span className="text-ink-faint">{TAG_ICON[t]}</span>{t}<span className="tabular ml-auto text-[0.75rem] text-ink-faint">{n}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {bm.length > 0 && <button onClick={() => setShow(show === 'bookmarked' ? 'all' : 'bookmarked')} className="mt-3 flex w-full items-center gap-2 border-t border-line pt-3 text-[0.8125rem] text-ink-mid hover:text-brand-600"><Bookmark size={13} /> {bm.length} bookmarked<span className="ml-auto text-[0.75rem] text-ink-faint">{show === 'bookmarked' ? 'Show all' : 'Show'}</span></button>}
        </Card>
        <Card className="p-5">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-mid">Act on it</p>
          <div className="mt-2 space-y-1">
            <Link to={`/w/${slug}/monitoring`} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[0.8125rem] text-ink-mid hover:bg-surface-sunken hover:text-ink"><BellRing size={14} className="text-ink-faint" />Turn a finding into an alert<ArrowRight size={13} className="ml-auto text-ink-faint" /></Link>
            <Link to={`/w/${slug}/reports/builder${carry}`} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[0.8125rem] text-ink-mid hover:bg-surface-sunken hover:text-ink"><Table2 size={14} className="text-ink-faint" />Dig in with the report builder<ArrowRight size={13} className="ml-auto text-ink-faint" /></Link>
          </div>
        </Card>
      </aside>
      </div>
    </div>
  )
}

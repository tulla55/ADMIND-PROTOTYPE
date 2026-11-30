import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer } from 'recharts'
import { BellRing, Clock, Mail, MoreHorizontal, Play, Plus, Trash2, X } from 'lucide-react'
import { useAckAlert, useAlertRules, useAlerts, useCampaigns, useCreateAlertRule, useDeleteAlertRule } from '@/api/hooks'
import { ApiError } from '@/api/client'
import type { AlertRule, AlertRuleInput, MetricKey, ProviderKey, RuleCondition, RuleEntity } from '@/api/types'
import { useCan, useSlug } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { METRIC_LABEL, PROVIDER_LABEL, fmtDateTime, fmtMetric, isNum, pctChange } from '@/lib/format'
import { Badge, Button, Card, Dialog, Skeleton, TabBar, toast } from '@/components/ui'
import { PageHeader } from '@/components/data'
import { NoAccess, QueryState } from '@/components/states'

const RULE_METRICS: MetricKey[] = ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'leads', 'conversions', 'cpa', 'video_views']
const PLATFORMS: ProviderKey[] = ['meta', 'google_ads', 'tiktok']
const SCHEDULE_LABEL = { continuously: 'continuously', hourly: 'every hour', daily: 'once a day' } as const
const NOTIFY_LABEL = { instantly: 'instantly', once_per_day: 'once per day', weekly: 'weekly digest' } as const

interface Template { id: string; group: string; sentence: string; tags: string[]; preset: Omit<AlertRuleInput, 'recipients' | 'schedule' | 'notify'> }
const TEMPLATES: Template[] = [
  { id: 'tpl_spend_cap', group: 'Budget & pacing', sentence: 'Spend across [workspace] is above [value] in the last 7 days.', tags: ['All platforms', 'Last 7 days'], preset: { name: 'Spend cap', entity: 'workspace', conditions: [{ metric: 'spend', op: 'above', value: 300000, count: 'absolute' }] } },
  { id: 'tpl_spend_jump', group: 'Budget & pacing', sentence: 'Spend on [platform] is up more than [%] from the previous week.', tags: ['Meta', 'Week over week'], preset: { name: 'Spend jump on Meta', entity: 'platform', entityId: 'meta', conditions: [{ metric: 'spend', op: 'above', value: 25, count: 'pct_change' }] } },
  { id: 'tpl_no_delivery', group: 'Delivery', sentence: 'Impressions for [campaign] fall below [value] in the last 7 days.', tags: ['One campaign', 'Last 7 days'], preset: { name: 'Delivery stalled', entity: 'campaign', conditions: [{ metric: 'impressions', op: 'below', value: 1000, count: 'absolute' }] } },
  { id: 'tpl_reach_drop', group: 'Delivery', sentence: 'Impressions on [platform] drop more than [%] from the previous week.', tags: ['Google Ads', 'Week over week'], preset: { name: 'Reach drop on Google', entity: 'platform', entityId: 'google_ads', conditions: [{ metric: 'impressions', op: 'below', value: -20, count: 'pct_change' }] } },
  { id: 'tpl_cpa', group: 'Efficiency', sentence: 'Cost per result for [workspace] is above [value].', tags: ['All platforms', 'Last 7 days'], preset: { name: 'CPA ceiling', entity: 'workspace', conditions: [{ metric: 'cpa', op: 'above', value: 400, count: 'absolute' }] } },
  { id: 'tpl_cpc', group: 'Efficiency', sentence: 'CPC on [platform] rises more than [%] from the previous week.', tags: ['Meta', 'Week over week'], preset: { name: 'CPC creeping up', entity: 'platform', entityId: 'meta', conditions: [{ metric: 'cpc', op: 'above', value: 15, count: 'pct_change' }] } },
  { id: 'tpl_ctr', group: 'Engagement', sentence: 'CTR for [workspace] drops more than [%] from the previous week.', tags: ['All platforms', 'Week over week'], preset: { name: 'CTR drop', entity: 'workspace', conditions: [{ metric: 'ctr', op: 'below', value: -10, count: 'pct_change' }] } },
  { id: 'tpl_leads', group: 'Engagement', sentence: 'Leads for [workspace] are below [value] in the last 7 days.', tags: ['All platforms', 'Last 7 days'], preset: { name: 'Leads below plan', entity: 'workspace', conditions: [{ metric: 'leads', op: 'below', value: 200, count: 'absolute' }] } },
]
const GROUPS = [...new Set(TEMPLATES.map((t) => t.group))]

function TokenSentence({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\])/).map((p, i) => p.startsWith('[') ? <span key={i} className="font-mono text-[0.75rem] text-brand-600">{p}</span> : <span key={i}>{p}</span>)}</>
}
const condText = (c: RuleCondition) => c.count === 'pct_change' ? `${c.op === 'above' ? 'rises more than' : 'drops more than'} ${Math.abs(c.value)}% vs previous period` : `is ${c.op} ${fmtMetric(c.metric, c.value, 'USD', false)}`

// ---------- Builder ----------
function RuleBuilder({ slug, initial, open, onClose }: { slug: string; initial?: Partial<AlertRuleInput>; open: boolean; onClose: () => void }) {
  const camps = useCampaigns(slug)
  const create = useCreateAlertRule(slug)
  const [r, setR] = useState<AlertRuleInput>(() => ({
    name: '', entity: 'workspace', conditions: [{ metric: 'spend', op: 'above', value: 0, count: 'absolute' }], schedule: 'continuously', notify: 'once_per_day', recipients: [], ...initial,
  }))
  const [email, setEmail] = useState('')
  const [err, setErr] = useState<{ field?: string; message: string } | null>(null)
  const setC = (i: number, patch: Partial<RuleCondition>) => setR((s) => ({ ...s, conditions: s.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))
  const addEmail = () => {
    const e = email.trim().replace(/,$/, '')
    if (!e) return
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { setErr({ field: 'recipients', message: `${e} is not an email address` }); return }
    setR((s) => ({ ...s, recipients: s.recipients.includes(e) ? s.recipients : [...s.recipients, e] })); setEmail(''); setErr(null)
  }
  const save = () => {
    setErr(null)
    create.mutate(r, {
      onSuccess: (rule) => { toast({ title: 'Alert created', body: rule.status.state === 'triggered' ? 'It is already triggered on current data.' : `Checking ${SCHEDULE_LABEL[rule.schedule]}.`, tone: 'good' }); onClose() },
      onError: (e) => setErr(e instanceof ApiError ? { field: e.details?.field as string | undefined, message: e.message } : { message: String(e) }),
    })
  }
  const tok = 'token appearance-none bg-transparent pr-0.5 outline-none'
  return (
    <Dialog open={open} onClose={onClose} title="New alert" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={create.isPending}>Create alert</Button></>}>
      <div className="space-y-4">
        <div>
          <p className="text-[0.75rem] text-ink-faint">Name</p>
          <input autoFocus value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="e.g. Visits_test" className={cn('mt-1 w-full bg-transparent text-[1.25rem] outline-none placeholder:text-ink-faint', err?.field === 'name' && 'text-bad-700')} />
        </div>
        <div>
          <p className="text-[0.8125rem] font-medium">The condition</p>
          <div className={cn('mt-2 rounded-2xl bg-brand-50/50 px-5 py-4 text-[0.875rem] leading-9 text-ink-soft', (err?.field === 'conditions' || err?.field === 'entityId') && 'ring-1 ring-bad-500/40')}>
            <div>
              <span className="text-ink">Apply condition to</span>{' '}
              <select value={r.entity} onChange={(e) => setR({ ...r, entity: e.target.value as RuleEntity, entityId: undefined })} className={tok} aria-label="Entity">
                <option value="workspace">whole workspace</option><option value="platform">a platform</option><option value="campaign">a campaign</option>
              </select>
              {r.entity === 'platform' && <> <select value={r.entityId ?? ''} onChange={(e) => setR({ ...r, entityId: e.target.value })} className={tok} aria-label="Platform"><option value="" disabled>pick platform</option>{PLATFORMS.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}</select></>}
              {r.entity === 'campaign' && <> <select value={r.entityId ?? ''} onChange={(e) => setR({ ...r, entityId: e.target.value })} className={cn(tok, 'max-w-[16.25rem]')} aria-label="Campaign"><option value="" disabled>pick campaign</option>{camps.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
              , and trigger alert when…
            </div>
            {r.conditions.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-x-1.5">
                {i > 0 && <span className="mr-1 rounded-full bg-white px-2 text-[0.6875rem] font-medium uppercase leading-5 text-ink-faint">or</span>}
                <span className="text-ink">the value of</span>
                <select value={c.metric} onChange={(e) => setC(i, { metric: e.target.value as MetricKey })} className={tok} aria-label="KPI">{RULE_METRICS.map((m) => <option key={m} value={m}>{METRIC_LABEL[m]}</option>)}</select>
                <select value={`${c.op}`} onChange={(e) => setC(i, { op: e.target.value as 'above' | 'below' })} className={tok} aria-label="Operator">
                  <option value="above">{c.count === 'pct_change' ? 'rises more than' : 'is above'}</option><option value="below">{c.count === 'pct_change' ? 'changes below' : 'is below'}</option>
                </select>
                <input type="number" value={Number.isFinite(c.value) ? c.value : ''} onChange={(e) => setC(i, { value: e.target.value === '' ? NaN : Number(e.target.value) })} placeholder="enter value" aria-label="Value"
                  className="w-28 border-b border-dashed border-brand-200 bg-transparent text-center text-brand-600 outline-none placeholder:text-ink-faint focus:border-brand-500" />
                <span>, count</span>
                <select value={c.count} onChange={(e) => setC(i, { count: e.target.value as 'absolute' | 'pct_change' })} className={tok} aria-label="Count">
                  <option value="absolute">absolute value</option><option value="pct_change">% vs previous period</option>
                </select>
                {r.conditions.length > 1 && <button onClick={() => setR((s) => ({ ...s, conditions: s.conditions.filter((_, j) => j !== i) }))} className="ml-1 rounded-full p-1 text-ink-faint hover:bg-white hover:text-ink" aria-label="Remove condition"><X size={13} /></button>}
              </div>
            ))}
            <button onClick={() => setR((s) => ({ ...s, conditions: [...s.conditions, { metric: 'clicks', op: 'below', value: 0, count: 'absolute' }] }))} className="mt-2 rounded-xl bg-white/80 px-3 text-[0.8125rem] leading-8 text-brand-600 hover:bg-white">..or (add condition)</button>
            <p className="mt-1 text-[0.75rem] leading-5 text-ink-faint">Checked over the last 7 complete days. "% vs previous period" compares with the 7 days before.</p>
          </div>
        </div>
        <div className="rounded-2xl border border-line p-5">
          <p className="flex items-center gap-2 text-[0.875rem] font-semibold"><Mail size={15} className="text-ink-faint" /> Updates</p>
          <div className="mt-4 grid gap-4 text-[0.8125rem] sm:grid-cols-[9.375rem_1fr] sm:items-center">
            <span className="text-ink-soft">Schedule</span>
            <div className="flex items-center gap-2"><Clock size={14} className="text-ink-faint" /><select value={r.schedule} onChange={(e) => setR({ ...r, schedule: e.target.value as AlertRuleInput['schedule'] })} className="h-9 rounded-xl border border-line bg-white px-3 outline-none">{Object.entries(SCHEDULE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <span className="text-ink-soft">Email and notifications</span>
            <select value={r.notify} onChange={(e) => setR({ ...r, notify: e.target.value as AlertRuleInput['notify'] })} className="h-9 w-fit rounded-xl border border-line bg-white px-3 outline-none">{Object.entries(NOTIFY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <span className="self-start pt-1.5 text-ink-soft">Recipients</span>
            <div className={cn('flex flex-wrap items-center gap-1.5 rounded-xl border px-2 py-1.5', err?.field === 'recipients' ? 'border-bad-500' : 'border-line')}>
              {r.recipients.map((e) => <span key={e} className="inline-flex items-center gap-1 rounded-full bg-violet-50 py-0.5 pl-2.5 pr-1 text-[0.75rem] text-violet-700">{e}<button onClick={() => setR((s) => ({ ...s, recipients: s.recipients.filter((x) => x !== e) }))} className="rounded-full p-0.5 hover:bg-white" aria-label={`Remove ${e}`}><X size={11} /></button></span>)}
              <input value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addEmail() } }} onBlur={addEmail} placeholder="enter email…" className="bare-input h-7 min-w-[10rem] flex-1 bg-transparent px-1 outline-none placeholder:text-ink-faint" aria-label="Add recipient" />
            </div>
          </div>
        </div>
        {err && <p className="rounded-xl bg-bad-50 px-4 py-2.5 text-[0.8125rem] text-bad-700">{err.message}</p>}
      </div>
    </Dialog>
  )
}

// ---------- Rule card ----------
function RuleCard({ rule, onDelete, campName }: { rule: AlertRule; onDelete: () => void; campName: (id?: string) => string }) {
  const [menu, setMenu] = useState(false)
  const st = rule.status
  const first = rule.conditions[0]
  const scope = rule.entity === 'workspace' ? 'Whole workspace' : rule.entity === 'platform' ? PROVIDER_LABEL[rule.entityId as ProviderKey] : campName(rule.entityId)
  const delta = pctChange(st.current, st.previous)
  const flat = !rule.series.length || rule.series.every((v) => !isNum(v) || v === 0)
  return (
    <Card className="flex flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <span className="text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ink-faint">{scope}</span>
        <span className="ml-auto">{st.state === 'triggered' ? <Badge tone="bad" dot>Triggered</Badge> : st.state === 'no_data' ? <Badge tone="nodata" dot>No data</Badge> : <Badge tone="good" dot>OK</Badge>}</span>
        <div className="relative">
          <button onClick={() => setMenu((v) => !v)} className="rounded-full p-1 text-ink-faint hover:bg-surface-sunken hover:text-ink" aria-label="Alert actions"><MoreHorizontal size={16} /></button>
          {menu && <div className="absolute right-0 z-10 mt-1 w-36 rounded-xl bg-white p-1 shadow-pop" onMouseLeave={() => setMenu(false)}><button onClick={onDelete} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[0.8125rem] text-bad-700 hover:bg-bad-50"><Trash2 size={13} /> Delete</button></div>}
        </div>
      </div>
      <div className="flex-1 px-5 pb-4 pt-2">
        <p className="text-[0.9375rem] font-semibold">{rule.name}</p>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-soft">
          {rule.conditions.map((c, i) => <span key={i}>{i > 0 && <b className="text-ink"> or </b>}<span className="text-brand-600">{METRIC_LABEL[c.metric]}</span> {condText(c)}</span>)}
        </p>
        <div className="mt-3 h-14">
          {flat ? (
            <div className="flex h-full flex-col justify-center gap-1.5"><div className="border-t-2 border-dashed border-line" /><p className="text-center text-[0.6875rem] text-ink-faint">No activity in the last 7 days</p></div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rule.series.map((v, i) => ({ i, v: isNum(v) ? v : null }))}><Line type="monotone" dataKey="v" dot={false} strokeWidth={2} stroke={st.state === 'triggered' ? '#EE5D5D' : '#15965F'} /></LineChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="tabular text-[1.25rem] font-semibold">{fmtMetric(first.metric, st.current, 'USD')}</span>
          {delta !== undefined && <span className={cn('tabular text-[0.75rem] font-medium', delta >= 0 ? 'text-good-700' : 'text-bad-700')}>{delta >= 0 ? '+' : ''}{delta.toFixed(1)}% vs prior 7 days</span>}
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-5 py-2.5 text-[0.75rem] text-ink-soft">
        <span className="whitespace-nowrap">Checks {SCHEDULE_LABEL[rule.schedule]}</span>
        <span className="ml-auto truncate text-right">{rule.recipients.length ? `${rule.recipients.length} recipient${rule.recipients.length > 1 ? 's' : ''}, ${NOTIFY_LABEL[rule.notify]}` : 'In-app only'}</span>
      </div>
    </Card>
  )
}

// ---------- Page ----------
export default function MonitoringPage() {
  const slug = useSlug()
  const can = useCan()
  const rules = useAlertRules(slug)
  const sys = useAlerts(slug)
  const ack = useAckAlert(slug)
  const del = useDeleteAlertRule(slug)
  const camps = useCampaigns(slug)
  const [tab, setTab] = useState<'mine' | 'templates' | 'system'>('mine')
  const [group, setGroup] = useState(GROUPS[0])
  const [builder, setBuilder] = useState<{ key: number; initial?: Partial<AlertRuleInput> } | null>(null)
  const campName = useMemo(() => { const m = new Map((camps.data ?? []).map((c) => [c.id, c.name])); return (id?: string) => m.get(id ?? '') ?? 'Campaign' }, [camps.data])
  if (!can('nav.analytics')) return <NoAccess />
  const triggered = rules.data?.filter((r) => r.status.state === 'triggered').length ?? 0
  const openSys = sys.data?.filter((a) => a.state === 'raised').length ?? 0
  const tabs = [
    { value: 'mine' as const, label: 'My alerts', count: rules.data?.length },
    { value: 'templates' as const, label: 'Templates', count: TEMPLATES.length },
    { value: 'system' as const, label: 'System alerts', count: openSys },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title="Alerts" subtitle={`Watch the KPIs that matter. ${triggered} of your alerts ${triggered === 1 ? 'is' : 'are'} triggered on current data.`}
        actions={<Button variant="primary" onClick={() => setBuilder({ key: Date.now() })}><Plus size={14} /> New alert</Button>}
        tabs={<TabBar value={tab} onChange={setTab} tabs={tabs} />} />
      <div className={cn('grid items-start gap-5', tab !== 'templates' && 'xl:grid-cols-[minmax(0,1fr)_19rem]')}>
      <Card className="min-w-0">

        {tab === 'mine' && (
          <div className="p-5">
            <QueryState q={rules} isEmpty={(d) => d.length === 0} empty={
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600"><BellRing size={18} /></span>
                <p className="text-[0.875rem] font-medium">No custom alerts yet</p>
                <p className="max-w-sm text-[0.8125rem] text-ink-soft">Start from a template or write your own condition, like “CPC on Meta rises more than 15%”.</p>
                <div className="mt-2 flex gap-2"><Button onClick={() => setTab('templates')}>Browse templates</Button><Button variant="primary" onClick={() => setBuilder({ key: Date.now() })}>New alert</Button></div>
              </div>}>
              {(list) => (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {list.map((r) => <RuleCard key={r.id} rule={r} campName={campName} onDelete={() => del.mutate(r.id, { onSuccess: () => toast({ title: 'Alert deleted', tone: 'neutral' }) })} />)}
                  {/* Always end the grid with an add tile so a short list reads as intentional, not unfinished. */}
                  <button onClick={() => setBuilder({ key: Date.now() })} className="flex min-h-[12rem] flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed border-line text-[0.8125rem] font-medium text-ink-soft transition-colors hover:border-brand-200 hover:bg-brand-50/40 hover:text-brand-700 focus-visible:border-brand-500">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-sunken"><Plus size={16} /></span>
                    New alert
                    <span className="text-[0.75rem] font-normal text-ink-faint">or start from a template</span>
                  </button>
                </div>
              )}
            </QueryState>
          </div>
        )}

        {tab === 'templates' && (
          <div className="grid md:grid-cols-[13.75rem_1fr]">
            <div className="border-r border-line p-4">
              <p className="px-2 pb-2 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ink-faint">Conditions</p>
              {GROUPS.map((g) => (
                <button key={g} onClick={() => setGroup(g)} className={cn('block w-full rounded-xl px-3 py-2 text-left text-[0.8125rem] transition-colors', g === group ? 'bg-brand-50 font-medium text-brand-600' : 'text-ink-soft hover:bg-surface-sunken hover:text-ink')}>{g}</button>
              ))}
            </div>
            <div className="p-6">
              <p className="text-[0.9375rem] font-semibold">{group}</p>
              <p className="mt-1 text-[0.8125rem] text-ink-soft">Ready-made alerts. Run one to open it with sensible values, then adjust and save.</p>
              <div className="mt-4 divide-y divide-line">
                {TEMPLATES.filter((t) => t.group === group).map((t) => (
                  <div key={t.id} className="flex items-center gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.875rem] text-ink"><TokenSentence text={t.sentence} /></p>
                      <div className="mt-2 flex flex-wrap gap-1.5">{t.tags.map((x) => <span key={x} className="rounded-full bg-brand-50/70 px-2.5 py-0.5 font-mono text-[0.6875rem] text-brand-600">{x}</span>)}</div>
                    </div>
                    <Button size="sm" onClick={() => setBuilder({ key: Date.now(), initial: { ...t.preset, templateId: t.id } })}><Play size={12} /> Run</Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'system' && (
          <div className="p-5">
            <p className="mb-3 text-[0.8125rem] text-ink-soft">Raised automatically from targets, delivery checks and sync health. You can't edit these, only acknowledge them.</p>
            <QueryState q={sys} isEmpty={(d) => d.length === 0} empty={<p className="py-10 text-center text-[0.8125rem] text-ink-soft">No system alerts. Add targets to campaigns to get pacing alerts.</p>}>
              {(list) => (
                <div className="space-y-2">
                  {list.map((a) => (
                    <div key={a.id} className={cn('flex flex-wrap items-start gap-3 rounded-2xl bg-surface-muted px-4 py-3', a.state !== 'raised' && 'opacity-60')}>
                      <Badge tone={a.severity === 'critical' ? 'bad' : 'warn'}>{a.kind}</Badge>
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.8125rem] font-medium">{a.title}</p>
                        <p className="mt-0.5 text-[0.75rem] text-ink-soft">{a.detail}</p>
                        <p className="mt-1 text-[0.6875rem] text-ink-faint">{fmtDateTime(a.raisedAt)}</p>
                      </div>
                      {a.campaignId && <Link to={`/w/${slug}/campaigns?campaign=${a.campaignId}`} className="text-[0.75rem] font-medium text-brand-600">Open campaign</Link>}
                      {a.state === 'raised' ? <Button size="sm" variant="ghost" onClick={() => ack.mutate(a.id)}>Acknowledge</Button> : <span className="text-[0.75rem] text-ink-faint">Acknowledged</span>}
                    </div>
                  ))}
                </div>
              )}
            </QueryState>
          </div>
        )}
      </Card>
      {tab !== 'templates' && (
        <aside className="space-y-4 xl:sticky xl:top-4" aria-label="Alerts summary">
          <Card className="p-5">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-mid">Status</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className={cn('rounded-xl px-3 py-2.5', triggered ? 'bg-bad-50' : 'bg-surface-muted')}><p className={cn('tabular text-[1.5rem] font-semibold leading-none', triggered && 'text-bad-700')}>{rules.isPending ? '–' : triggered}</p><p className="mt-1 text-[0.75rem] text-ink-soft">Triggered</p></div>
              <div className={cn('rounded-xl px-3 py-2.5', openSys ? 'bg-warn-50' : 'bg-surface-muted')}><p className={cn('tabular text-[1.5rem] font-semibold leading-none', openSys && 'text-warn-700')}>{sys.isPending ? '–' : openSys}</p><p className="mt-1 text-[0.75rem] text-ink-soft">System, open</p></div>
            </div>
            {tab !== 'system' && openSys > 0 && <button onClick={() => setTab('system')} className="mt-3 text-[0.8125rem] font-medium text-brand-600 hover:text-brand-700">Review system alerts →</button>}
          </Card>
          <Card className="p-5">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-mid">Quick start</p>
            <p className="mt-1 text-[0.75rem] text-ink-soft">Popular templates. Run one, adjust, save.</p>
            <ul className="mt-3 divide-y divide-line">
              {TEMPLATES.slice(0, 4).map((t) => (
                <li key={t.id} className="flex items-start gap-3 py-2.5">
                  <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug text-ink"><TokenSentence text={t.sentence} /></p>
                  <Button size="sm" variant="ghost" onClick={() => setBuilder({ key: Date.now(), initial: { ...t.preset, templateId: t.id } })} aria-label="Run template"><Play size={12} /></Button>
                </li>
              ))}
            </ul>
            <button onClick={() => setTab('templates')} className="mt-1 text-[0.8125rem] font-medium text-brand-600 hover:text-brand-700">All {TEMPLATES.length} templates →</button>
          </Card>
        </aside>
      )}
      </div>
      {builder && <RuleBuilder key={builder.key} slug={slug} initial={builder.initial} open onClose={() => setBuilder(null)} />}
      {rules.isFetching && !rules.isPending && <Skeleton className="hidden" />}
    </div>
  )
}

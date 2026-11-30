import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { ApiError } from '@/api/client'
import { useSaveTargets } from '@/api/hooks'
import type { MetricKey, Target, TargetPeriod } from '@/api/types'
import { METRIC_LABEL } from '@/lib/format'
import { Button, Field, Input, Select, toast } from '@/components/ui'

type Row = { metric: MetricKey; value: string; period: TargetPeriod; start: string; end: string }
const METRICS: MetricKey[] = ['leads', 'installs', 'conversions', 'clicks', 'impressions', 'video_views', 'spend']

/** One targets model: a flight is just a target with fixed dates, paced daily. */
export function TargetForm({ slug, campaignId, existing, defaultMetric, onDone }: { slug: string; campaignId: string; existing: Target[]; defaultMetric: MetricKey; onDone: () => void }) {
  const save = useSaveTargets(slug, campaignId)
  const [rows, setRows] = useState<Row[]>(existing.length
    ? existing.map((t) => ({ metric: t.metric, value: String(t.value), period: t.period, start: t.start, end: t.end ?? '' }))
    : [{ metric: defaultMetric, value: '', period: 'month', start: '2026-11-01', end: '' }])
  const [errors, setErrors] = useState<Record<string, string>>({})

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const validate = () => {
    const e: Record<string, string> = {}
    rows.forEach((r, i) => {
      if (!(Number(r.value) > 0)) e[`${i}.value`] = 'Enter a number above 0'
      if (!r.start) e[`${i}.start`] = 'Required'
      if (r.period === 'flight' && !r.end) e[`${i}.end`] = 'A flight needs an end date'
      if (r.end && r.end < r.start) e[`${i}.end`] = 'Ends before it starts'
    })
    setErrors(e)
    return Object.keys(e).length === 0
  }
  const submit = () => {
    if (!validate()) return
    save.mutate(rows.map((r) => ({ metric: r.metric, value: Number(r.value), period: r.period, start: r.start, end: r.end || null })), {
      onSuccess: () => { toast({ title: 'Targets saved', body: 'Pacing and alerts will catch up after the next data refresh.', tone: 'good' }); onDone() },
      onError: (err) => toast({ title: 'Could not save targets', body: err instanceof ApiError ? `Check ${String(err.details?.field ?? 'the form')}.` : undefined, tone: 'bad' }),
    })
  }

  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="rounded-lg border border-line bg-white p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-ink-soft">Target {i + 1}</p>
            {rows.length > 1 && <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className="text-ink-faint hover:text-bad-700" aria-label="Remove target"><Trash2 size={14} /></button>}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Field label="Metric"><Select className="w-full" value={r.metric} onChange={(e) => update(i, { metric: e.target.value as MetricKey })}>{METRICS.map((m) => <option key={m} value={m}>{METRIC_LABEL[m]}</option>)}</Select></Field>
            <Field label="Target value" error={errors[`${i}.value`]}><Input type="number" min={0} value={r.value} invalid={!!errors[`${i}.value`]} onChange={(e) => update(i, { value: e.target.value })} /></Field>
            <Field label="Period"><Select className="w-full" value={r.period} onChange={(e) => update(i, { period: e.target.value as TargetPeriod })}><option value="month">Every month</option><option value="week">Every week</option><option value="flight">Flight (fixed dates)</option></Select></Field>
            <Field label={r.period === 'flight' ? 'Flight start' : 'From'} error={errors[`${i}.start`]}><Input type="date" value={r.start} onChange={(e) => update(i, { start: e.target.value })} /></Field>
            <Field label={r.period === 'flight' ? 'Flight end' : 'Until (optional)'} error={errors[`${i}.end`]}><Input type="date" value={r.end} invalid={!!errors[`${i}.end`]} onChange={(e) => update(i, { end: e.target.value })} /></Field>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button size="sm" variant="ghost" onClick={() => setRows([...rows, { metric: defaultMetric, value: '', period: 'month', start: '2026-11-01', end: '' }])}><Plus size={14} /> Add target</Button>
        <div className="flex gap-2">
          <Button size="sm" onClick={onDone}>Cancel</Button>
          <Button size="sm" variant="primary" disabled={save.isPending} onClick={submit}>{save.isPending ? 'Saving…' : 'Save targets'}</Button>
        </div>
      </div>
    </div>
  )
}

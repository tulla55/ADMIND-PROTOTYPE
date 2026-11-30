import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { useCreateWorkspace } from '@/api/hooks'
import type { MetricKey } from '@/api/types'
import { METRIC_LABEL } from '@/lib/format'
import { Can } from '@/lib/permissions'
import { Button, Card, Field, Input, Select, toast } from '@/components/ui'
import { PageHeader } from '@/components/data'
import { NoAccess } from '@/components/states'
import { cn } from '@/lib/cn'

const KPI_CHOICES: MetricKey[] = ['leads', 'installs', 'conversions', 'clicks', 'impressions', 'video_views', 'spend']

export default function NewWorkspacePage() {
  const nav = useNavigate()
  const create = useCreateWorkspace()
  const [step, setStep] = useState(0)
  const [f, setF] = useState({ name: '', legalClient: '', currency: 'KES', language: 'English', category: '', positioning: '', competitors: '', primaryKpis: [] as MetricKey[] })
  const fieldErr = create.error instanceof ApiError ? (create.error.details?.field as string | undefined) : undefined
  const steps = ['Client', 'Brand context', 'Goals & KPIs']

  const submit = () => create.mutate({ name: f.name, legalClient: f.legalClient, currency: f.currency, language: f.language, category: f.category, primaryKpis: f.primaryKpis }, {
    onSuccess: (w) => { toast({ title: `${w.name} created`, body: 'Next: connect a data source.', tone: 'good' }); nav(`/w/${w.slug}/datahub/sources`) },
    onError: () => setStep(0),
  })

  return (
    <Can perm="workspaces.create" fallback={<NoAccess />}>
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader title="New workspace" subtitle="One workspace per client. You can connect data right after." />
        <ol className="flex gap-2">
          {steps.map((s, i) => <li key={s} className={cn('flex-1 rounded-lg border px-3 py-2 text-[0.8125rem] font-medium', i === step ? 'border-brand-500 bg-brand-50 text-brand-700' : i < step ? 'border-line bg-white text-ink' : 'border-line bg-white text-ink-faint')}>{i + 1}. {s}</li>)}
        </ol>
        <Card className="space-y-4 p-5">
          {step === 0 && (<>
            <Field label="Workspace name" error={fieldErr === 'name' ? (create.error as ApiError).code === 'CONFLICT' ? 'A workspace with this name already exists.' : 'Enter a name.' : undefined}>
              <Input value={f.name} invalid={fieldErr === 'name'} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Safaricom" autoFocus />
            </Field>
            <Field label="Legal client"><Input value={f.legalClient} onChange={(e) => setF({ ...f, legalClient: e.target.value })} placeholder="Registered company name" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Default currency"><Select className="w-full" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>KES</option><option>USD</option><option>UGX</option><option>TZS</option></Select></Field>
              <Field label="Language"><Select className="w-full" value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option>English</option><option>Swahili</option><option>French</option></Select></Field>
            </div>
          </>)}
          {step === 1 && (<>
            <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Telecoms" /></Field>
            <Field label="Positioning" hint="One line on how the brand wants to be seen. Used to ground AI summaries."><Input value={f.positioning} onChange={(e) => setF({ ...f, positioning: e.target.value })} /></Field>
            <Field label="Competitors" hint="Comma-separated"><Input value={f.competitors} onChange={(e) => setF({ ...f, competitors: e.target.value })} /></Field>
          </>)}
          {step === 2 && (
            <Field label="Primary KPIs" hint="These decide which KPI cards show first across Analytics and Reports.">
              <div className="mt-1 flex flex-wrap gap-2">
                {KPI_CHOICES.map((k) => {
                  const on = f.primaryKpis.includes(k)
                  return <button key={k} type="button" onClick={() => setF({ ...f, primaryKpis: on ? f.primaryKpis.filter((x) => x !== k) : [...f.primaryKpis, k] })}
                    className={cn('rounded-full border px-3 py-1 text-[0.8125rem]', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-ink-soft hover:text-ink')}>{METRIC_LABEL[k]}</button>
                })}
              </div>
            </Field>
          )}
        </Card>
        <div className="flex justify-between">
          <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : nav('/'))}>{step ? 'Back' : 'Cancel'}</Button>
          {step < 2 ? <Button variant="primary" disabled={step === 0 && !f.name.trim()} onClick={() => setStep(step + 1)}>Continue</Button>
            : <Button variant="primary" disabled={create.isPending} onClick={submit}>{create.isPending ? 'Creating…' : 'Create workspace'}</Button>}
        </div>
      </div>
    </Can>
  )
}

import { useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { CheckCircle2, FileSpreadsheet, Loader2, PlugZap, RotateCw, Upload as UploadIcon } from 'lucide-react'
import { ApiError } from '@/api/client'
import { useAssignAccount, useConnections, useHealth, useRetrySync, useSyncRuns, useUpload, useUploads, useWorkspaces } from '@/api/hooks'
import type { Connection, SyncRun } from '@/api/types'
import { useCan, useSlug } from '@/lib/permissions'
import { REASON_LABEL, fmtDateTime, fmtNum } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Badge, Button, Card, CardHeader, Dialog, Select, Skeleton, TabNav, toast } from '@/components/ui'
import { HealthBadge, PageHeader, ProviderDot } from '@/components/data'
import { NoAccess, QueryState } from '@/components/states'

const runTone: Record<SyncRun['status'], 'good' | 'warn' | 'bad' | 'brand'> = { succeeded: 'good', partial: 'warn', failed: 'bad', running: 'brand' }

function Overview() {
  const slug = useSlug()
  const can = useCan()
  const health = useHealth(slug)
  const runs = useSyncRuns(slug)
  const retry = useRetrySync(slug)
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Data health" subtitle="Numbers only count as reportable when their account is healthy. Each problem shows its reason." actions={health.data && <HealthBadge state={health.data.health} />} />
        <div className="pt-3">
          <QueryState q={health} isEmpty={(d) => d.accounts.length === 0} empty={<div className="px-5 pb-6 text-[0.8125rem] text-ink-soft">No accounts connected yet. Start in <b>Sources</b>.</div>}>
            {(d) => (
              <ul className="divide-y divide-line border-t border-line">
                {d.accounts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <ProviderDot provider={a.provider} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.8125rem] font-medium">{a.name}</p>
                      <p className="text-xs text-ink-soft">{a.reason ? REASON_LABEL[a.reason] ?? a.reason : 'All rows processed'} · last success {fmtDateTime(a.lastSuccessAt)}</p>
                    </div>
                    <HealthBadge state={a.state} />
                    {can('datahub.retry_sync') && a.state !== 'ok' && (
                      <Button size="sm" disabled={retry.isPending} onClick={() => retry.mutate(a.id, { onSuccess: () => toast({ title: `Sync started for ${a.name}`, body: 'Progress shows in the sync log below.' }) })}><RotateCw size={13} /> Re-run sync</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </div>
      </Card>
      <Card>
        <CardHeader title="Sync log" subtitle="Every run records rows fetched and rows processed, so a failure is never silent" />
        <div className="mt-3 overflow-x-auto">
          <QueryState q={runs} isEmpty={(d) => d.length === 0} compact>
            {(d) => (
              <table className="w-full min-w-[44rem] text-[0.8125rem] [&_td]:whitespace-nowrap">
                <thead><tr className="border-y border-line bg-surface-muted text-ink-soft">{['Account', 'Started', 'Status', 'Rows fetched', 'Rows processed', 'Issue'].map((h, i) => <th key={h} className={cn('px-4 py-2 font-medium first:pl-5 last:pr-5', i === 3 || i === 4 ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
                <tbody>
                  {d.slice(0, 15).map((r) => (
                    <tr key={r.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-2.5 pl-5"><span className="inline-flex items-center gap-2"><ProviderDot provider={r.provider} />{r.accountName}</span></td>
                      <td className="px-4 py-2.5 text-ink-soft">{fmtDateTime(r.startedAt)}</td>
                      <td className="px-4 py-2.5"><Badge tone={runTone[r.status]}>{r.status === 'running' && <Loader2 size={11} className="animate-spin" />}{r.status}</Badge></td>
                      <td className="tabular px-4 py-2.5 text-right">{r.status === 'running' ? '—' : fmtNum(r.rowsFetched)}</td>
                      <td className={cn('tabular px-4 py-2.5 text-right', r.rowsFetched > 0 && r.rowsNormalized === 0 && 'font-medium text-bad-700')}>{r.status === 'running' ? '—' : fmtNum(r.rowsNormalized)}</td>
                      <td className="px-4 py-2.5 pr-5 text-ink-soft">{r.errorCode ? REASON_LABEL[r.errorCode] ?? r.errorCode : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </QueryState>
        </div>
        <div className="h-3" />
      </Card>
    </div>
  )
}

const statusChip: Record<Connection['status'], { tone: 'good' | 'warn' | 'bad' | 'neutral' | 'brand' | 'nodata'; label: string }> = {
  connected: { tone: 'good', label: 'Connected' }, needs_reauth: { tone: 'warn', label: 'Reconnect needed' }, error: { tone: 'bad', label: 'Sync errors' },
  not_connected: { tone: 'neutral', label: 'Not connected' }, coming_soon: { tone: 'neutral', label: 'Coming soon' },
}

function AssignAccount({ accountId }: { accountId: string }) {
  const { data: ws } = useWorkspaces()
  const assign = useAssignAccount()
  const [v, setV] = useState('')
  return (
    <div className="flex items-center gap-1.5">
      <Select value={v} onChange={(e) => setV(e.target.value)} className="h-7 text-xs"><option value="">Assign to workspace…</option>{ws?.map((w) => <option key={w.slug} value={w.slug}>{w.name}</option>)}</Select>
      <Button size="sm" disabled={!v || assign.isPending} onClick={() => assign.mutate({ accountId, workspace: v }, { onSuccess: () => toast({ title: 'Account assigned', body: 'It will appear in that workspace after its first sync.', tone: 'good' }) })}>Assign</Button>
    </div>
  )
}

type Chip = { tone: 'good' | 'warn' | 'bad' | 'neutral' | 'brand' | 'nodata'; label: string }
/**
 * One verdict per connector, derived from the accounts that feed *this* workspace, so the pill and the footer can't disagree.
 * "Syncing daily" is only claimed when the connector is connected, maps to this workspace and every mapped account is delivering rows.
 */
function connectorState(c: Connection, slug: string): { chip: Chip; syncing: boolean; note?: string } {
  if (c.status === 'coming_soon') return { chip: statusChip.coming_soon, syncing: false, note: 'Not available yet. It will appear here when it ships.' }
  if (c.status === 'not_connected') return { chip: statusChip.not_connected, syncing: false }
  if (c.status === 'needs_reauth') return { chip: statusChip.needs_reauth, syncing: false, note: 'Syncing is paused until the connection is renewed.' }
  const mine = c.accounts.filter((a) => a.workspace === slug)
  if (!mine.length) return { chip: { tone: 'neutral', label: 'Not in this workspace' }, syncing: false, note: c.accounts.some((a) => a.workspace === null) ? 'Assign an account below to start syncing it here.' : undefined }
  if (mine.some((a) => a.state === 'error')) return { chip: statusChip.error, syncing: false, note: 'Syncs run daily but rows are failing. See Health for the reason.' }
  if (mine.some((a) => a.state === 'stale')) return { chip: { tone: 'warn', label: 'Stale' }, syncing: false, note: 'No successful sync in over 24 hours.' }
  if (mine.every((a) => a.state === 'no_data')) return { chip: { tone: 'nodata', label: 'No data' }, syncing: false, note: 'Connected, but the provider reported no delivery.' }
  return { chip: mine.some((a) => a.state === 'partial') ? { tone: 'warn', label: 'Partial' } : statusChip.connected, syncing: true }
}

function Sources() {
  const slug = useSlug()
  const can = useCan()
  const q = useConnections(slug)
  return (
    <QueryState q={q}>
      {(list) => (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c, i) => {
            const { chip, syncing, note } = connectorState(c, slug)
            const live = c.status !== 'coming_soon' && c.status !== 'not_connected'
            return (
              <Card key={`${c.provider}-${i}`} className={cn('flex flex-col p-5', c.status === 'coming_soon' && 'bg-surface-muted shadow-[0_0_0_1px_theme(colors.line)]')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line"><ProviderDot provider={c.provider} className="h-3 w-3" /></span>
                    <div><p className="text-sm font-semibold">{c.label}</p>{live && c.lastSyncAt && <p className="text-xs text-ink-faint">Last sync {fmtDateTime(c.lastSyncAt)}</p>}</div>
                  </div>
                  <Badge tone={chip.tone}>{chip.label}</Badge>
                </div>
                {c.accounts.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {c.accounts.map((a) => (
                      <li key={a.id} className="rounded-lg bg-surface-muted px-3 py-2">
                        <div className="flex items-center justify-between gap-2"><span className="truncate text-[0.8125rem]">{a.name}</span>{a.workspace === null ? <Badge>Unassigned</Badge> : <HealthBadge state={a.state} />}</div>
                        {a.reason && a.workspace !== null && <p className="mt-0.5 text-xs text-ink-faint">{REASON_LABEL[a.reason] ?? a.reason}</p>}
                        {a.workspace === null && (can('admin.assign_accounts') ? <div className="mt-2"><AssignAccount accountId={a.id} /></div> : <p className="mt-1 text-xs text-ink-faint">An admin with “assign accounts” can map this to a workspace.</p>)}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto pt-4">
                  {c.status === 'not_connected' && (can('admin.connections') ? <Button size="sm" variant="primary" onClick={() => toast({ title: `Connecting ${c.label}`, body: 'In production this opens the provider sign-in.' })}><PlugZap size={14} /> Connect</Button> : <p className="text-xs text-ink-faint">Ask an admin to connect this source.</p>)}
                  {(c.status === 'error' || c.status === 'needs_reauth') && can('admin.connections') && <Button size="sm" onClick={() => toast({ title: `Reconnecting ${c.label}`, body: 'In production this re-runs the provider sign-in.' })}>Reconnect</Button>}
                  {syncing ? <span className="inline-flex items-center gap-1 text-xs text-good-700"><CheckCircle2 size={13} /> Syncing daily</span>
                    : note && <p className={cn('text-xs text-ink-faint', c.status === 'error' && 'mt-2')}>{note}</p>}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </QueryState>
  )
}

function Datasets() {
  const slug = useSlug()
  const can = useCan()
  const q = useUploads(slug)
  const upload = useUpload(slug)
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const err = upload.error instanceof ApiError && upload.error.code === 'VALIDATION_FAILED' ? 'Upload an .xlsx or .csv file.' : null
  return (
    <Card>
      <CardHeader title="Uploaded datasets" subtitle="Uploads go through the same pipeline as API sources. Only processed rows reach reports."
        actions={can('datahub.upload') && <Button size="sm" variant="primary" onClick={() => { setFile(null); upload.reset(); setOpen(true) }}><UploadIcon size={14} /> Upload</Button>} />
      <div className="mt-3">
        <QueryState q={q} isEmpty={(d) => d.length === 0} compact empty={<p className="px-5 py-8 text-center text-[0.8125rem] text-ink-soft">No uploads yet.</p>}>
          {(d) => (
            <ul className="divide-y divide-line border-t border-line">
              {d.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <FileSpreadsheet size={18} className="text-ink-faint" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] font-medium">{u.fileName}</p>
                    <p className="text-xs text-ink-soft">{u.uploadedBy} · {fmtDateTime(u.uploadedAt)}{u.errorCode && ` · ${REASON_LABEL[u.errorCode] ?? u.errorCode}`}</p>
                  </div>
                  <span className="tabular text-xs text-ink-soft">{fmtNum(u.rowsNormalized)} of {fmtNum(u.rows)} rows processed</span>
                  <Badge tone={u.status === 'normalized' ? 'good' : u.status === 'failed' ? 'bad' : u.status === 'partial' ? 'warn' : 'brand'}>{u.status === 'processing' && <Loader2 size={11} className="animate-spin" />}{u.status === 'normalized' ? 'Processed' : u.status === 'failed' ? 'Not processed' : u.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
      <div className="h-3" />
      <Dialog open={open} onClose={() => setOpen(false)} title="Upload a dataset"
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={!file || upload.isPending} onClick={() => file && upload.mutate({ fileName: file.name, rows: Math.max(10, Math.round(file.size / 120)) }, { onSuccess: () => { setOpen(false); toast({ title: 'Upload received', body: 'Processing usually takes under a minute.' }) } })}>{upload.isPending ? 'Uploading…' : 'Upload'}</Button></>}>
        <button onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed border-line px-4 py-8 text-center hover:border-brand-500">
          <UploadIcon size={20} className="text-ink-faint" />
          <span className="text-sm font-medium">{file ? file.name : 'Choose an .xlsx or .csv file'}</span>
          <span className="text-xs text-ink-faint">Needs a date column and one row per day per campaign</span>
        </button>
        <input ref={input} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {err && <p className="mt-2 text-xs text-bad-700">{err}</p>}
      </Dialog>
    </Card>
  )
}

export default function DataHubPage() {
  const slug = useSlug()
  const can = useCan()
  if (!can('datahub.view')) return <NoAccess />
  const base = `/w/${slug}/datahub`
  return (
    <div className="space-y-5">
      <PageHeader title="DataHub" subtitle="Connect sources, check data health and fix problems before they reach a report"
        tabs={<TabNav tabs={[{ to: `${base}/overview`, label: 'Health' }, { to: `${base}/sources`, label: 'Sources' }, { to: `${base}/datasets`, label: 'Datasets' }]} />} />
      <Routes>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<Overview />} />
        <Route path="sources" element={<Sources />} />
        <Route path="datasets" element={<Datasets />} />
        <Route path="*" element={<Skeleton className="h-10" />} />
      </Routes>
    </div>
  )
}

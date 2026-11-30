import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { UseQueryResult } from '@tanstack/react-query'
import { AlertTriangle, Inbox, Lock, PlugZap, RotateCw } from 'lucide-react'
import { ApiError, errorCopy } from '@/api/client'
import type { ProviderKey } from '@/api/types'
import { PROVIDER_LABEL } from '@/lib/format'
import { Button, Skeleton } from '@/components/ui'

function Shell({ icon, title, body, action, compact }: { icon: ReactNode; title: string; body: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'gap-1.5 py-8' : 'gap-2 py-14'}`}>
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-sunken text-ink-soft">{icon}</div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="max-w-sm text-[0.8125rem] text-ink-soft">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/** Connected, but nothing in this date range. Not the same as zero performance or "not connected". */
export const EmptyState = ({ title = 'No data in this range', body = 'The source is connected but returned nothing for these dates.', action, compact }: { title?: string; body?: ReactNode; action?: ReactNode; compact?: boolean }) =>
  <Shell icon={<Inbox size={18} />} title={title} body={body} action={action} compact={compact} />

export function ConnectState({ provider, compact }: { provider?: ProviderKey | string; compact?: boolean }) {
  const { slug } = useParams()
  const name = provider ? PROVIDER_LABEL[provider as ProviderKey] ?? String(provider) : 'this source'
  return (
    <Shell icon={<PlugZap size={18} />} title={`Connect ${name} to see this view`} compact={compact}
      body={`${name} isn't connected for this workspace yet. Once it syncs, this view fills in automatically.`}
      action={slug && <Link to={`/w/${slug}/datahub/sources`}><Button variant="primary" size="sm">Go to DataHub sources</Button></Link>} />
  )
}

export const NoAccess = ({ compact }: { compact?: boolean }) =>
  <Shell icon={<Lock size={18} />} title={errorCopy.FORBIDDEN.title} body={errorCopy.FORBIDDEN.body} compact={compact} />

export function ErrorPanel({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const e = error instanceof ApiError ? error : null
  if (e?.code === 'PROVIDER_NOT_CONNECTED') return <ConnectState provider={String(e.details?.provider ?? '')} compact={compact} />
  if (e?.code === 'FORBIDDEN') return <NoAccess compact={compact} />
  const copy = errorCopy[e?.code ?? 'INTERNAL']
  return (
    <Shell icon={<AlertTriangle size={18} />} title={copy.title} compact={compact}
      body={<>{copy.body}{e?.requestId && <span className="mt-1 block text-xs text-ink-faint">Reference {e.requestId}</span>}</>}
      action={onRetry && <Button size="sm" onClick={onRetry}><RotateCw size={14} /> Try again</Button>} />
  )
}

/** Shows loading, error, empty or data for one query. Each panel has its own query, so one failure doesn't blank the page. */
export function QueryState<T>({ q, skeleton, isEmpty, empty, children, compact }: {
  q: UseQueryResult<T>; skeleton?: ReactNode; isEmpty?: (d: T) => boolean; empty?: ReactNode; children: (d: T) => ReactNode; compact?: boolean
}) {
  if (q.isPending) return <>{skeleton ?? <div className="space-y-2 p-5"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-32 w-full" /></div>}</>
  if (q.isError) return <ErrorPanel error={q.error} onRetry={() => q.refetch()} compact={compact} />
  if (isEmpty?.(q.data)) return <>{empty ?? <EmptyState compact={compact} />}</>
  return <>{children(q.data)}</>
}

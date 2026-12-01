import { Link } from 'react-router-dom'
import { ArrowRight, Plus, PlugZap } from 'lucide-react'
import { useMe, useWorkspaces } from '@/api/hooks'
import { fmtDate } from '@/lib/format'
import { useCan } from '@/lib/permissions'
import { Badge, Button, Card, Skeleton } from '@/components/ui'
import { HealthBadge, PageHeader } from '@/components/data'
import { ProviderLogos } from '@/components/data/ProviderLogos'
import { ErrorPanel } from '@/components/states'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

export default function HomePage() {
  const { data: me } = useMe()
  const q = useWorkspaces()
  const can = useCan()
  const active = q.data?.filter((w) => w.status === 'active') ?? []
  const drafts = q.data?.filter((w) => w.status === 'draft') ?? []
  return (
    <div className="space-y-4">
      <PageHeader title={`${greeting()}${me ? `, ${me.user.name.split(' ')[0]}` : ''}`} subtitle="Pick a client to get started. The badge tells you if their data is ready to report on."
        actions={can('workspaces.create') && <Link to="/workspaces/new"><Button variant="primary"><Plus size={15} /> New workspace</Button></Link>} />
      {q.isError && <ErrorPanel error={q.error} onRetry={() => q.refetch()} />}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-ink-soft">Live workspaces</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.isPending && [0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}
          {active.map((w) => (
            <Card key={w.slug} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[0.9375rem] font-semibold">{w.name}</p>
                  <p className="text-xs text-ink-faint">{w.category}</p>
                </div>
                <HealthBadge state={w.health} />
              </div>
              <ProviderLogos providers={w.connectedSources} className="mt-3" />
              <p className="mt-3 text-xs text-ink-soft">Data through {fmtDate(w.dataThrough, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 pt-3">
                <Link to={`/w/${w.slug}/home`}><Button className="w-full">Open <ArrowRight size={14} /></Button></Link>
                {w.health !== 'ok'
                  ? <Link to={`/w/${w.slug}/datahub`}><Button variant="ghost">Fix data</Button></Link>
                  : <span aria-hidden className="invisible"><Button variant="ghost" tabIndex={-1}>Fix data</Button></span>}
              </div>
            </Card>
          ))}
        </div>
      </section>
      {drafts.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-ink-soft">Set up next</h2>
          <Card>
            <ul className="divide-y divide-line">
              {drafts.map((w) => (
                <li key={w.slug} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-sunken text-xs font-semibold text-ink-soft">{w.name[0]}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{w.name}</p>
                    <p className="text-xs text-ink-faint">{w.category} · no sources connected</p>
                  </div>
                  <Badge>Draft</Badge>
                  <Link to={`/w/${w.slug}/datahub/sources`}><Button size="sm"><PlugZap size={14} /> Connect data</Button></Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  )
}

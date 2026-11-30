import { useAtl } from '@/api/hooks'
import { useSlug } from '@/lib/permissions'
import { Card, Skeleton } from '@/components/ui'
import { ErrorPanel } from '@/components/states'

/** ATL (TV, radio, print) comes from IPSOS AdWatch. Until it's connected the tab says so plainly. */
export function AtlTab() {
  const slug = useSlug()
  const q = useAtl(slug)
  return (
    <Card>
      {q.isPending ? <div className="p-6"><Skeleton className="h-40" /></div> : q.isError ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} /> : <p className="p-6 text-sm">ATL data loaded.</p>}
    </Card>
  )
}

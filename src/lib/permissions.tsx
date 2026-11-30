import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useMe } from '@/api/hooks'
import type { PermissionKey } from '@/api/types'

/**
 * The server works out permissions (roles, workspace grants, client limits). The client only reads the result.
 * Org-wide permissions live under '*'.
 */
export function useCan() {
  const { data: me } = useMe()
  const { slug } = useParams()
  return (perm: PermissionKey, ws: string | undefined = slug) => {
    if (!me) return false
    if (me.permissions['*']?.includes(perm)) return true
    return !!ws && !!me.permissions[ws]?.includes(perm)
  }
}

export function Can({ perm, ws, children, fallback = null }: { perm: PermissionKey; ws?: string; children: ReactNode; fallback?: ReactNode }) {
  const can = useCan()
  return <>{can(perm, ws) ? children : fallback}</>
}

/**
 * Campaigns is the one home for per-campaign data. Managers get there through nav.campaigns;
 * read-only roles (Viewer, Client Viewer) get there through analytics.campaigns.view, which used to guard
 * the old Analytics → Campaigns tab. Editing (markup, targets) has its own permissions.
 */
export const CAMPAIGNS_PAGE_PERMS: PermissionKey[] = ['nav.campaigns', 'analytics.campaigns.view']

export const useSlug = () => {
  const { slug } = useParams()
  if (!slug) throw new Error('useSlug used outside a workspace route')
  return slug
}

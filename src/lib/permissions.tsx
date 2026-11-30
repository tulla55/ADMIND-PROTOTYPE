import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useMe } from '@/api/hooks'
import type { PermissionKey } from '@/api/types'

/**
 * Permissions are resolved on the server (roles ∪, ∩ workspace grant, − client limits).
 * The client only reads the result. Org-level permissions live under '*'.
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
 * The Campaigns page is the single home for per-campaign data. Managers reach it through nav.campaigns;
 * read-only roles (Viewer, Client Viewer) through analytics.campaigns.view, which used to gate the old
 * Analytics → Campaigns tab. Editing (markup, targets) stays behind its own permissions.
 */
export const CAMPAIGNS_PAGE_PERMS: PermissionKey[] = ['nav.campaigns', 'analytics.campaigns.view']

export const useSlug = () => {
  const { slug } = useParams()
  if (!slug) throw new Error('useSlug used outside a workspace route')
  return slug
}

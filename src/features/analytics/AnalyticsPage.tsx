import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useCampaigns } from '@/api/hooks'
import { useCarryParams } from '@/lib/filters'
import { useCan, useSlug } from '@/lib/permissions'
import { TabNav } from '@/components/ui'
import { PageHeader } from '@/components/data'
import { FilterBar } from '@/components/data/FilterBar'
import { NoAccess } from '@/components/states'
import { ExecutiveTab } from './ExecutiveTab'
import { PaidMediaTab } from './PaidMediaTab'
import { DigitalTab } from './DigitalTab'
import { SeoWebTab } from './SeoWebTab'
import { AtlTab } from './AtlTab'
import type { PermissionKey } from '@/api/types'

const TABS: { path: string; label: string; perm: PermissionKey; el: ReactNode }[] = [
  { path: 'executive', label: 'Executive', perm: 'analytics.executive.view', el: <ExecutiveTab /> },
  { path: 'paid-media', label: 'Paid Media', perm: 'analytics.paid_media.view', el: <PaidMediaTab /> },
  { path: 'digital', label: 'Digital', perm: 'analytics.digital.view', el: <DigitalTab /> },
  { path: 'seo-web', label: 'SEO & Web', perm: 'analytics.seo_web.view', el: <SeoWebTab /> },
  { path: 'atl', label: 'ATL', perm: 'analytics.atl.view', el: <AtlTab /> },
]

export default function AnalyticsPage() {
  const slug = useSlug()
  const can = useCan()
  const carry = useCarryParams()
  const campaigns = useCampaigns(slug)
  const visible = TABS.filter((t) => can(t.perm))
  if (!can('nav.analytics') || !visible.length) return can('analytics.campaigns.view') ? <Navigate to={`/w/${slug}/campaigns${carry}`} replace /> : <NoAccess />
  const platforms = [...new Set(campaigns.data?.map((c) => c.provider) ?? [])]
  return (
    <div className="space-y-5">
      <PageHeader title="Analytics" subtitle="Every number reads the reconciled ledger and is compared with its target" actions={<FilterBar platforms={platforms} />}
        tabs={<TabNav tabs={visible.map((t) => ({ to: `/w/${slug}/analytics/${t.path}${carry}`, label: t.label }))} />} />
      <Routes>
        <Route index element={<Navigate to={`${visible[0].path}${carry}`} replace />} />
        {/* Per-campaign data moved to the Campaigns page; keep old links and bookmarks working. */}
        <Route path="campaigns" element={<Navigate to={`/w/${slug}/campaigns${carry}`} replace />} />
        {visible.map((t) => <Route key={t.path} path={t.path} element={t.el} />)}
        <Route path="*" element={<NoAccess />} />
      </Routes>
    </div>
  )
}

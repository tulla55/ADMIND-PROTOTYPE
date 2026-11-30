import type { Campaign } from '@/api/types'
import { Badge } from '@/components/ui'

const LABEL: Record<Campaign['status'], string> = { active: 'Active', paused: 'Paused', ended: 'Ended' }

/**
 * One pill per campaign. "Active" next to "Not delivering" read as a contradiction,
 * so a delivery flag replaces the status pill instead of sitting beside it.
 */
export function CampaignStatus({ c }: { c: Pick<Campaign, 'status' | 'flags'> }) {
  if (c.status === 'active' && c.flags.includes('active_not_delivering')) {
    return <span title="Active in the ad platform, but nothing has delivered recently"><Badge tone="bad" dot>Not delivering</Badge></span>
  }
  return <Badge tone={c.status === 'active' ? 'good' : 'neutral'} dot>{LABEL[c.status]}</Badge>
}

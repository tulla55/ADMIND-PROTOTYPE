import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  AlertRule, AlertRuleInput, SavedReport, SavedReportInput,
  Alert, Campaign, CampaignDetail, Connection, Coverage, ExportJob, Insight, Invitation, Me, MetricsQuery, MetricsResponse,
  NotificationSettings, Pacing, PermissionKey, ReportPack, Role, SyncRun, Target, Upload, User, Workspace,
} from './types'

// Every workspace-scoped key starts with ['ws', slug] so a workspace switch never mixes caches,
// and Refresh can invalidate one workspace in a single call.
export const qk = {
  me: ['me'] as const,
  workspaces: ['workspaces'] as const,
  ws: (slug: string) => ['ws', slug] as const,
  metrics: (slug: string, q: MetricsQuery) => ['ws', slug, 'metrics', q] as const,
  campaigns: (slug: string) => ['ws', slug, 'campaigns'] as const,
  campaign: (slug: string, id: string) => ['ws', slug, 'campaign', id] as const,
  targets: (slug: string, campaign?: string) => ['ws', slug, 'targets', campaign ?? 'all'] as const,
  pacing: (slug: string) => ['ws', slug, 'pacing'] as const,
  alerts: (slug: string) => ['ws', slug, 'alerts'] as const,
  insight: (slug: string, panel: string, q: object) => ['ws', slug, 'insight', panel, q] as const,
  health: (slug: string) => ['ws', slug, 'health'] as const,
  seo: (slug: string, q: object) => ['ws', slug, 'seo', q] as const,
  atl: (slug: string) => ['ws', slug, 'atl'] as const,
  syncRuns: (slug: string) => ['ws', slug, 'sync-runs'] as const,
  uploads: (slug: string) => ['ws', slug, 'uploads'] as const,
  reports: (slug: string) => ['ws', slug, 'reports'] as const,
  notif: (slug: string) => ['ws', slug, 'notification-settings'] as const,
  connections: (slug?: string) => ['connections', slug ?? 'all'] as const,
  roles: ['roles'] as const,
  permissions: ['permissions'] as const,
  users: ['users'] as const,
  invitations: ['invitations'] as const,
}

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: () => api.get<Me>('/me'), staleTime: Infinity })
export const useWorkspaces = () => useQuery({ queryKey: qk.workspaces, queryFn: () => api.get<Workspace[]>('/workspaces') })
export const useWorkspace = (slug: string) => useQuery({ queryKey: [...qk.ws(slug), 'detail'], queryFn: () => api.get<Workspace>(`/workspaces/${slug}`) })
export const useHealth = (slug: string) => useQuery({ queryKey: qk.health(slug), queryFn: () => api.get<Coverage>(`/workspaces/${slug}/health`) })

export function useMetrics(slug: string, q: MetricsQuery, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: qk.metrics(slug, q),
    queryFn: () => api.get<MetricsResponse>(`/workspaces/${slug}/metrics`, {
      metrics: q.metrics, dimensions: q.dimensions, from: q.from, to: q.to, grain: q.grain, cost: q.cost,
      currency: q.currency, platform: q.platform, campaign: q.campaign,
    }),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
  })
}

export const useCampaigns = (slug: string) => useQuery({ queryKey: qk.campaigns(slug), queryFn: () => api.get<Campaign[]>(`/workspaces/${slug}/campaigns`) })
export const useCampaign = (slug: string, id: string | null) =>
  useQuery({ queryKey: qk.campaign(slug, id ?? ''), queryFn: () => api.get<CampaignDetail>(`/workspaces/${slug}/campaigns/${id}`), enabled: !!id })
export const useTargets = (slug: string, campaign?: string) =>
  useQuery({ queryKey: qk.targets(slug, campaign), queryFn: () => api.get<Target[]>(`/workspaces/${slug}/targets`, { campaign }) })
export const usePacing = (slug: string) => useQuery({ queryKey: qk.pacing(slug), queryFn: () => api.get<Pacing[]>(`/workspaces/${slug}/pacing`) })
export const useAlerts = (slug: string) => useQuery({ queryKey: qk.alerts(slug), queryFn: () => api.get<Alert[]>(`/workspaces/${slug}/alerts`) })

export function useInsight(slug: string, panel: string, q: object, enabled = true) {
  return useQuery({
    queryKey: qk.insight(slug, panel, q),
    queryFn: () => api.get<Insight>(`/workspaces/${slug}/insights/${panel}`, q as Record<string, string>),
    enabled, staleTime: 10 * 60_000, retry: false,
  })
}

export interface SeoData {
  coverage: Coverage
  series: { date: string; sessions: number; users: number }[]
  channels: { channel: string; sessions: number }[]
  topPages: { page: string; views: number; engagement: number }[]
  queries: { query: string; clicks: number; impressions: number; position: number; branded: boolean }[]
}
export const useSeo = (slug: string, q: object) => useQuery({ queryKey: qk.seo(slug, q), queryFn: () => api.get<SeoData>(`/workspaces/${slug}/seo`, q as Record<string, string>), retry: false })
export const useAtl = (slug: string) => useQuery({ queryKey: qk.atl(slug), queryFn: () => api.get<unknown>(`/workspaces/${slug}/atl`), retry: false })

export const useConnections = (slug?: string) => useQuery({ queryKey: qk.connections(slug), queryFn: () => api.get<Connection[]>('/connections', { workspace: slug }) })
export const useSyncRuns = (slug: string) => useQuery({
  queryKey: qk.syncRuns(slug), queryFn: () => api.get<SyncRun[]>(`/workspaces/${slug}/sync-runs`),
  refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'running') ? 1500 : false),
})
export const useUploads = (slug: string) => useQuery({
  queryKey: qk.uploads(slug), queryFn: () => api.get<Upload[]>(`/workspaces/${slug}/uploads`),
  refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'processing') ? 1500 : false),
})
export const useReports = (slug: string) => useQuery({ queryKey: qk.reports(slug), queryFn: () => api.get<ReportPack[]>(`/workspaces/${slug}/reports`) })
export const useNotificationSettings = (slug: string) => useQuery({ queryKey: qk.notif(slug), queryFn: () => api.get<NotificationSettings>(`/workspaces/${slug}/notification-settings`) })

export const useRoles = () => useQuery({ queryKey: qk.roles, queryFn: () => api.get<Role[]>('/roles') })
export const usePermissionList = () => useQuery({ queryKey: qk.permissions, queryFn: () => api.get<PermissionKey[]>('/permissions'), staleTime: Infinity })
export const useUsers = () => useQuery({ queryKey: qk.users, queryFn: () => api.get<User[]>('/users') })
export const useInvitations = () => useQuery({ queryKey: qk.invitations, queryFn: () => api.get<Invitation[]>('/invitations') })

// ---------- mutations ----------
export function useSaveTargets(slug: string, campaignId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (targets: Omit<Target, 'id' | 'scope' | 'campaignId'>[]) => api.put<Target[]>(`/workspaces/${slug}/campaigns/${campaignId}/targets`, { targets }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ws', slug, 'targets'] })
      qc.invalidateQueries({ queryKey: qk.pacing(slug) })
      qc.invalidateQueries({ queryKey: qk.alerts(slug) })
      qc.invalidateQueries({ queryKey: ['ws', slug, 'insight'] })
    },
  })
}
export function useSetMarkup(slug: string, campaignId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (markupPct: number | null) => api.patch(`/workspaces/${slug}/campaigns/${campaignId}/markup`, { markupPct }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.ws(slug) }),
  })
}
export function useAckAlert(slug: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.post(`/workspaces/${slug}/alerts/${id}/ack`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.alerts(slug) })
      const prev = qc.getQueryData<Alert[]>(qk.alerts(slug))
      qc.setQueryData<Alert[]>(qk.alerts(slug), (old) => old?.map((a) => (a.id === id ? { ...a, state: 'acknowledged' } : a)))
      return { prev }
    },
    onError: (_e, _id, ctx) => ctx?.prev && qc.setQueryData(qk.alerts(slug), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.alerts(slug) }),
  })
}
export function useRetrySync(slug: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (accountId: string) => api.post<SyncRun>(`/workspaces/${slug}/sync-runs`, { accountId }), onSuccess: () => qc.invalidateQueries({ queryKey: qk.syncRuns(slug) }) })
}
export function useUpload(slug: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: { fileName: string; rows: number }) => api.post<Upload>(`/workspaces/${slug}/uploads`, b), onSuccess: () => qc.invalidateQueries({ queryKey: qk.uploads(slug) }) })
}
export function useAssignAccount() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: { accountId: string; workspace: string }) => api.post(`/provider-accounts/${b.accountId}/assign`, { workspace: b.workspace }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['connections'] }); qc.invalidateQueries({ queryKey: ['ws'] }) } })
}
export function useCreateExport(slug: string) {
  return useMutation({ mutationFn: (b: { format: ExportJob['format']; from: string; to: string }) => api.post<ExportJob>(`/workspaces/${slug}/exports`, b) })
}
export const fetchExport = (id: string) => api.get<ExportJob>(`/exports/${id}`)
export function useCreateWorkspace() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: Partial<Workspace>) => api.post<Workspace>('/workspaces', b), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.workspaces }); qc.invalidateQueries({ queryKey: qk.me }) } })
}
export function useCreateRole() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (name: string) => api.post<Role>('/roles', { name }), onSuccess: () => qc.invalidateQueries({ queryKey: qk.roles }) })
}
export function useUpdateRole() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: { id: string; name?: string; permissions?: PermissionKey[] }) => api.patch<Role>(`/roles/${b.id}`, b), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.roles }); qc.invalidateQueries({ queryKey: qk.me }) } })
}
export function useUpdateUser() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: Partial<User> & { id: string }) => api.patch<User>(`/users/${b.id}`, b), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.users }); qc.invalidateQueries({ queryKey: qk.me }) } })
}
export function useInvite() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: { email: string; roleId: string; workspaces: string[] }) => api.post<Invitation>('/invitations', b), onSuccess: () => qc.invalidateQueries({ queryKey: qk.invitations }) })
}
export function useInvitationAction() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: { id: string; action: 'revoke' | 'resend' }) => api.post<Invitation>(`/invitations/${b.id}/${b.action}`), onSuccess: () => qc.invalidateQueries({ queryKey: qk.invitations }) })
}
export function useSaveNotificationSettings(slug: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: NotificationSettings) => api.put<NotificationSettings>(`/workspaces/${slug}/notification-settings`, b), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.notif(slug) }); qc.invalidateQueries({ queryKey: qk.alerts(slug) }) } })
}

// ---------- Monitoring rules ----------
export const useAlertRules = (slug: string) =>
  useQuery({ queryKey: ['ws', slug, 'alert-rules'], queryFn: () => api.get<AlertRule[]>(`/workspaces/${slug}/alert-rules`) })
export function useCreateAlertRule(slug: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: AlertRuleInput) => api.post<AlertRule>(`/workspaces/${slug}/alert-rules`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ws', slug, 'alert-rules'] }),
  })
}
export function useDeleteAlertRule(slug: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.del(`/workspaces/${slug}/alert-rules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ws', slug, 'alert-rules'] }),
  })
}

// ---------- Saved reports ----------
export const useSavedReports = (slug: string) =>
  useQuery({ queryKey: ['ws', slug, 'saved-reports'], queryFn: () => api.get<SavedReport[]>(`/workspaces/${slug}/saved-reports`) })
export function useSaveReport(slug: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: SavedReportInput) => api.post<SavedReport>(`/workspaces/${slug}/saved-reports`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ws', slug, 'saved-reports'] }),
  })
}
export function useDeleteSavedReport(slug: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.del(`/workspaces/${slug}/saved-reports/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ws', slug, 'saved-reports'] }),
  })
}

import { useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Check, Copy, Lock, Plus } from 'lucide-react'
import { ApiError } from '@/api/client'
import {
  useCreateRole, useInvitationAction, useInvitations, useInvite, useMe, useNotificationSettings, usePermissionList, useRoles,
  useSaveNotificationSettings, useUpdateRole, useUpdateUser, useUsers, useWorkspaces,
} from '@/api/hooks'
import type { NotificationSettings, PermissionKey, User } from '@/api/types'
import { useCan } from '@/lib/permissions'
import { fmtDateTime } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Badge, Button, Card, CardHeader, Dialog, Field, Input, Select, Switch, TabNav, toast } from '@/components/ui'
import { PageHeader } from '@/components/data'
import { ErrorPanel, NoAccess, QueryState } from '@/components/states'
import { api } from '@/api/client'
import { useQuery } from '@tanstack/react-query'

const GROUPS: { label: string; prefix: string[] }[] = [
  { label: 'Navigation', prefix: ['nav.'] },
  { label: 'Workspaces & campaigns', prefix: ['workspaces.', 'campaigns.', 'targets.'] },
  { label: 'Analytics', prefix: ['analytics.', 'cost.'] },
  { label: 'Reports', prefix: ['reports.'] },
  { label: 'DataHub', prefix: ['datahub.'] },
  { label: 'Administration', prefix: ['admin.', 'billing.'] },
]
const permLabel = (p: string) => p.split('.').slice(1).join(' ').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

function Roles() {
  const roles = useRoles()
  const all = usePermissionList()
  const update = useUpdateRole()
  const createRole = useCreateRole()
  const [sel, setSel] = useState<string | null>(null)
  const [draft, setDraft] = useState<PermissionKey[]>([])
  const [name, setName] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const role = roles.data?.find((r) => r.id === (sel ?? roles.data?.[0]?.id))
  useEffect(() => { if (role) { setDraft(role.permissions); setName(role.name) } }, [role])
  const dirty = role && (name !== role.name || draft.length !== role.permissions.length || draft.some((p) => !role.permissions.includes(p)))
  const conflict = update.error instanceof ApiError && update.error.code === 'CONFLICT'

  return (
    <QueryState q={roles}>
      {(list) => (
        <div className="grid gap-5 lg:grid-cols-[17.5rem_1fr]">
          <Card className="h-fit">
            <div className="flex items-center justify-between px-4 py-3"><p className="text-sm font-semibold">Roles</p><Button size="sm" variant="ghost" onClick={() => { setNewName(''); createRole.reset(); setNewOpen(true) }}><Plus size={14} /> New</Button></div>
            <ul className="border-t border-line p-1.5">
              {list.map((r) => (
                <li key={r.id}>
                  <button onClick={() => { setSel(r.id); update.reset() }} className={cn('flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[0.8125rem]', r.id === role?.id ? 'bg-surface-sunken font-medium' : 'hover:bg-surface-muted')}>
                    <span className="flex items-center gap-1.5 truncate">{r.protected && <Lock size={12} className="text-ink-faint" />}{r.name}</span>
                    <span className="tabular shrink-0 text-xs text-ink-faint">{r.permissions.length} · {r.userCount} {r.userCount === 1 ? 'user' : 'users'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {role && all.data && (
            <Card>
              <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
                <Field label="Role name" error={conflict ? 'Another role already has this name. Role names must be unique.' : undefined}>
                  <Input value={name} disabled={role.protected} invalid={conflict} onChange={(e) => setName(e.target.value)} className="w-64" />
                </Field>
                <span className="pb-2 text-xs text-ink-soft">{draft.length} of {all.data.length} permissions</span>
                {role.protected ? <Badge className="mb-2 ml-auto">Protected — cannot be edited</Badge> : (
                  <div className="mb-0.5 ml-auto flex gap-2">
                    <Button size="sm" disabled={!dirty} onClick={() => { setDraft(role.permissions); setName(role.name) }}>Discard</Button>
                    <Button size="sm" variant="primary" disabled={!dirty || update.isPending} onClick={() => update.mutate({ id: role.id, name, permissions: draft }, { onSuccess: () => toast({ title: 'Role saved', tone: 'good' }) })}>Save role</Button>
                  </div>
                )}
              </div>
              <div className="grid gap-x-8 gap-y-5 p-5 md:grid-cols-2">
                {GROUPS.map((g) => {
                  const perms = all.data.filter((p) => g.prefix.some((x) => p.startsWith(x)))
                  return (
                    <div key={g.label}>
                      <p className="mb-2 text-[0.8125rem] font-semibold text-ink">{g.label} <span className="font-normal text-ink-faint">· {perms.filter((p) => draft.includes(p)).length}/{perms.length}</span></p>
                      <ul className="space-y-1">
                        {perms.map((p) => (
                          <li key={p}>
                            {/* Read-only roles stay high contrast, so it reads as "granted, locked" and not a greyed-out control. */}
                            <label className={cn('group flex items-center gap-2.5 rounded-md py-0.5 text-[0.8125rem]', role.protected ? 'cursor-default text-ink-mid' : 'cursor-pointer text-ink')}>
                              <input type="checkbox" className="peer sr-only" disabled={role.protected} checked={draft.includes(p)} onChange={(e) => setDraft(e.target.checked ? [...draft, p] : draft.filter((x) => x !== p))} />
                              <span aria-hidden className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40',
                                draft.includes(p)
                                  ? role.protected ? 'border-ink-faint bg-ink-faint text-white' : 'border-brand-500 bg-brand-500 text-white'
                                  : role.protected ? 'border-line bg-surface-sunken' : 'border-[#C9CCDB] bg-white group-hover:border-brand-500')}>
                                {draft.includes(p) && <Check size={11} strokeWidth={3} />}
                              </span>
                              {permLabel(p)} <span className="font-mono text-[0.6875rem] text-ink-faint">{p}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
          <Dialog open={newOpen} onClose={() => setNewOpen(false)} title="New role" footer={<><Button onClick={() => setNewOpen(false)}>Cancel</Button><Button variant="primary" disabled={!newName.trim() || createRole.isPending} onClick={() => createRole.mutate(newName, { onSuccess: (r) => { setNewOpen(false); setSel(r.id) } })}>Create</Button></>}>
            <Field label="Role name" error={createRole.error instanceof ApiError && createRole.error.code === 'CONFLICT' ? 'A role with this name already exists.' : undefined}>
              <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} />
            </Field>
          </Dialog>
        </div>
      )}
    </QueryState>
  )
}

function UserEditor({ user, onClose }: { user: User; onClose: () => void }) {
  const roles = useRoles()
  const ws = useWorkspaces()
  const update = useUpdateUser()
  const [u, setU] = useState(user)
  const isClient = u.roleIds.some((r) => r.startsWith('r_client'))
  return (
    <Dialog open onClose={onClose} title={`Access for ${user.name}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!u.roleIds.length || update.isPending} onClick={() => update.mutate({ id: u.id, roleIds: u.roleIds, workspaces: u.workspaces, clientLimits: u.clientLimits }, { onSuccess: () => { toast({ title: 'Access updated', tone: 'good' }); onClose() } })}>Save</Button></>}>
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-medium">Roles <span className="font-normal text-ink-faint">· permissions combine across roles</span></p>
          <div className="flex flex-wrap gap-1.5">
            {roles.data?.map((r) => {
              const on = u.roleIds.includes(r.id)
              return <button key={r.id} onClick={() => setU({ ...u, roleIds: on ? u.roleIds.filter((x) => x !== r.id) : [...u.roleIds, r.id] })} className={cn('rounded-full border px-2.5 py-1 text-xs', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-ink-soft')}>{r.name}</button>
            })}
          </div>
          {!u.roleIds.length && <p className="mt-1 text-xs text-bad-700">Pick at least one role.</p>}
        </div>
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-medium">Workspaces</p>
          <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto">
            {ws.data?.map((w) => {
              const on = u.workspaces.includes(w.slug)
              const lim = u.clientLimits[w.slug] ?? { exports: true, insights: true }
              return (
                <div key={w.slug} className="rounded-lg border border-line px-2.5 py-1.5">
                  <label className="flex items-center gap-2 text-[0.8125rem]"><input type="checkbox" checked={on} onChange={(e) => setU({ ...u, workspaces: e.target.checked ? [...u.workspaces, w.slug] : u.workspaces.filter((x) => x !== w.slug) })} />{w.name}</label>
                  {on && isClient && (
                    <div className="mt-1 flex gap-3 pl-5 text-[0.6875rem] text-ink-soft">
                      <label className="flex items-center gap-1"><input type="checkbox" checked={lim.exports} onChange={(e) => setU({ ...u, clientLimits: { ...u.clientLimits, [w.slug]: { ...lim, exports: e.target.checked } } })} />Exports</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={lim.insights} onChange={(e) => setU({ ...u, clientLimits: { ...u.clientLimits, [w.slug]: { ...lim, insights: e.target.checked } } })} />AI insights</label>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {isClient && <p className="mt-1.5 text-xs text-ink-faint">Client limits only remove access; they never add permissions a role doesn't have.</p>}
        </div>
      </div>
    </Dialog>
  )
}

function Users() {
  const users = useUsers()
  const roles = useRoles()
  const [edit, setEdit] = useState<User | null>(null)
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? id
  return (
    <Card>
      <CardHeader title="Users and workspace access" subtitle="Effective access = roles combined, limited to granted workspaces, minus client limits" />
      <QueryState q={users}>
        {(list) => (
          <table className="mt-3 w-full text-[0.8125rem]">
            <thead><tr className="border-y border-line bg-surface-muted text-left text-ink-soft">{['User', 'Roles', 'Workspaces', 'Last active', ''].map((h) => <th key={h} className="px-4 py-2 font-medium first:pl-5 last:pr-5">{h}</th>)}</tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 pl-5"><p className="font-medium">{u.name}</p><p className="text-xs text-ink-faint">{u.email}</p></td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{u.roleIds.map((r) => <Badge key={r}>{roleName(r)}</Badge>)}</div></td>
                  <td className="px-4 py-3 text-ink-soft">{u.roleIds.includes('r_super') ? 'All (super admin)' : `${u.workspaces.length} workspace${u.workspaces.length === 1 ? '' : 's'}`}</td>
                  <td className="px-4 py-3 text-ink-soft">{fmtDateTime(u.lastActiveAt)}</td>
                  <td className="px-4 py-3 pr-5 text-right">{!u.roleIds.includes('r_super') && <Button size="sm" onClick={() => setEdit(u)}>Edit access</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </QueryState>
      <div className="h-3" />
      {edit && <UserEditor user={edit} onClose={() => setEdit(null)} />}
    </Card>
  )
}

function Invitations() {
  const inv = useInvitations()
  const roles = useRoles()
  const ws = useWorkspaces()
  const invite = useInvite()
  const action = useInvitationAction()
  const [f, setF] = useState({ email: '', roleId: 'r_client_viewer', workspaces: [] as string[] })
  const err = invite.error instanceof ApiError ? invite.error : null
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? id
  const tone = { pending: 'brand', accepted: 'good', revoked: 'neutral', expired: 'warn' } as const
  return (
    <div className="grid gap-5 lg:grid-cols-[22.5rem_1fr]">
      <Card className="h-fit p-5">
        <p className="text-sm font-semibold">Invite someone</p>
        <p className="mt-0.5 text-xs text-ink-soft">They can sign in with Google or a password. Links expire after 7 days.</p>
        <div className="mt-4 space-y-3">
          <Field label="Email" error={err?.code === 'VALIDATION_FAILED' ? 'Enter a valid email.' : err?.code === 'CONFLICT' ? 'This person already has access or a pending invite.' : undefined}>
            <Input type="email" value={f.email} invalid={!!err} onChange={(e) => { setF({ ...f, email: e.target.value }); invite.reset() }} placeholder="name@company.com" />
          </Field>
          <Field label="Role"><Select className="w-full" value={f.roleId} onChange={(e) => setF({ ...f, roleId: e.target.value })}>{roles.data?.filter((r) => !r.protected).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label="Workspaces">
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {ws.data?.map((w) => { const on = f.workspaces.includes(w.slug); return <button key={w.slug} type="button" onClick={() => setF({ ...f, workspaces: on ? f.workspaces.filter((x) => x !== w.slug) : [...f.workspaces, w.slug] })} className={cn('rounded-full border px-2.5 py-1 text-xs', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-ink-soft')}>{w.name}</button> })}
            </div>
          </Field>
          <Button variant="primary" className="w-full" disabled={!f.email || !f.workspaces.length || invite.isPending} onClick={() => invite.mutate(f, { onSuccess: () => { toast({ title: `Invitation sent to ${f.email}`, tone: 'good' }); setF({ ...f, email: '' }) } })}>Send invitation</Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Invitation history" />
        <QueryState q={inv}>
          {(list) => (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {list.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1"><p className="text-[0.8125rem] font-medium">{i.email}</p><p className="text-xs text-ink-soft">{roleName(i.roleId)} · {i.workspaces.join(', ')} · sent {fmtDateTime(i.sentAt)}{i.status === 'pending' && ` · expires ${fmtDateTime(i.expiresAt)}`}</p></div>
                  <Badge tone={tone[i.status]}>{i.status}</Badge>
                  {i.status === 'pending' && <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(`https://app.admind.com/invite/${i.id}`); toast({ title: 'Invite link copied' }) }}><Copy size={13} /></Button>}
                  {(i.status === 'pending' || i.status === 'expired') && <Button size="sm" onClick={() => action.mutate({ id: i.id, action: 'resend' })}>Resend</Button>}
                  {i.status === 'pending' && <Button size="sm" variant="danger" onClick={() => action.mutate({ id: i.id, action: 'revoke' })}>Revoke</Button>}
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Card>
    </div>
  )
}

function Notifications() {
  const ws = useWorkspaces()
  const [slug, setSlug] = useState<string>('')
  const active = slug || ws.data?.[0]?.slug || ''
  const q = useNotificationSettings(active)
  const save = useSaveNotificationSettings(active)
  const [s, setS] = useState<NotificationSettings | null>(null)
  const [recipients, setRecipients] = useState('')
  useEffect(() => { if (q.data) { setS(q.data); setRecipients(q.data.digestRecipients.join(', ')) } }, [q.data])
  const err = save.error instanceof ApiError ? String(save.error.details?.value ?? '') : null
  return (
    <Card>
      <CardHeader title="Notifications and alerts" subtitle="Per workspace" actions={<Select value={active} onChange={(e) => { setSlug(e.target.value); save.reset() }}>{ws.data?.map((w) => <option key={w.slug} value={w.slug}>{w.name}</option>)}</Select>} />
      {s && (
        <div className="divide-y divide-line p-5 pt-3">
          {([['riskAlerts', 'Campaign risk alerts', 'Pacing, delivery and data alerts for this workspace. Needs targets on campaigns.'], ['showAlertsToClients', 'Show alerts to client viewers', 'Off by default so clients only see reviewed issues.'], ['weeklyDigest', 'Weekly digest email', 'Mondays 09:00 Africa/Nairobi, sent through Resend.']] as const).map(([k, label, hint]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3.5">
              <div><p className="text-[0.8125rem] font-medium">{label}</p><p className="text-xs text-ink-soft">{hint}</p></div>
              <Switch checked={s[k]} onChange={(v) => setS({ ...s, [k]: v })} label={label} />
            </div>
          ))}
          {s.weeklyDigest && (
            <div className="py-3.5">
              <Field label="Digest recipients" hint="Comma-separated. Only @admind.com addresses can receive the internal digest." error={err ? `${err} isn't a @admind.com address.` : undefined}>
                <Input value={recipients} invalid={!!err} onChange={(e) => { setRecipients(e.target.value); save.reset() }} />
              </Field>
            </div>
          )}
          <div className="flex justify-end pt-4">
            <Button variant="primary" disabled={save.isPending} onClick={() => save.mutate({ ...s, digestRecipients: recipients.split(',').map((x) => x.trim()).filter(Boolean) }, { onSuccess: () => toast({ title: 'Notification settings saved', tone: 'good' }) })}>Save</Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function Billing() {
  const q = useQuery({ queryKey: ['billing'], queryFn: () => api.get<{ plan: string; seats: number; used: number; renewsOn: string }>('/billing'), retry: false })
  return (
    <Card>
      <CardHeader title="Billing" />
      {q.isError ? <ErrorPanel error={q.error} /> : q.data ? (
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <div><p className="text-xs text-ink-soft">Plan</p><p className="text-lg font-semibold">{q.data.plan}</p></div>
          <div><p className="text-xs text-ink-soft">Seats</p><p className="text-lg font-semibold">{q.data.used} / {q.data.seats}</p></div>
          <div><p className="text-xs text-ink-soft">Renews</p><p className="text-lg font-semibold">{q.data.renewsOn}</p></div>
        </div>
      ) : <div className="h-24" />}
    </Card>
  )
}

function Security() {
  const me = useMe()
  return (
    <Card>
      <CardHeader title="Account security" subtitle="Sign-in and protection for your account" />
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <div><p className="text-xs text-ink-soft">Email</p><p className="text-sm font-medium">{me.data?.user.email ?? '…'}</p></div>
        <div><p className="text-xs text-ink-soft">Two-factor authentication</p><p className="text-sm font-medium">Not enabled</p></div>
      </div>
    </Card>
  )
}

export default function SettingsPage() {
  const can = useCan()
  const tabs = useMemo(() => [
    { path: 'roles', label: 'Roles & permissions', show: can('admin.roles'), el: <Roles /> },
    { path: 'users', label: 'Users & access', show: can('admin.users'), el: <Users /> },
    { path: 'invitations', label: 'Invitations', show: can('admin.invitations'), el: <Invitations /> },
    { path: 'notifications', label: 'Notifications', show: can('admin.notifications'), el: <Notifications /> },
    { path: 'billing', label: 'Billing', show: true, el: <Billing /> },
    { path: 'security', label: 'Security', show: true, el: <Security /> },
  ], [can])
  const visible = tabs.filter((t) => t.show)
  if (!can('nav.settings')) return <NoAccess />
  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="Organization-wide settings"
        tabs={<TabNav tabs={visible.map((t) => ({ to: `/settings/${t.path}`, label: t.label }))} />} />
      <Routes>
        <Route index element={<Navigate to={visible[0].path} replace />} />
        {visible.map((t) => <Route key={t.path} path={t.path} element={t.el} />)}
        <Route path="*" element={<NoAccess />} />
      </Routes>
    </div>
  )
}

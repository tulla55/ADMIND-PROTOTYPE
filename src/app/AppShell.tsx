import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { BarChart3, Bell, BellRing, Menu, X, ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, Database, FileText, Home, LayoutGrid, Megaphone, Search, Settings, Sparkles, Table2, Zap } from 'lucide-react'
import { useAckAlert, useAlertRules, useAlerts, useHealth, useMe, useWorkspaces } from '@/api/hooks'
import type { PermissionKey } from '@/api/types'
import { CAMPAIGNS_PAGE_PERMS, useCan } from '@/lib/permissions'
import { useCarryParams } from '@/lib/filters'
import { cn } from '@/lib/cn'
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/media'
import { HEALTH_LABEL, REASON_LABEL, fmtDate, fmtDateTime } from '@/lib/format'
import { Badge } from '@/components/ui'
import { HealthBadge, ProviderDot } from '@/components/data'
import { CommandPalette } from '@/features/ask/CommandPalette'
import { PERSONAS } from '@/mock/seed'
import { getMockUserId, setMockUserId } from '@/mock/server'

const LAST_WS = 'admind.lastWorkspace'
const rememberWs = (slug: string) => { try { localStorage.setItem(LAST_WS, slug) } catch { /* ignore */ } }
const lastWs = () => { try { return localStorage.getItem(LAST_WS) } catch { return null } }

const RAIL_KEY = 'admind.rail'
function NavItem({ to, icon, label, end, collapsed, badge }: { to: string; icon: ReactNode; label: string; end?: boolean; collapsed?: boolean; badge?: number }) {
  const count = badge && badge > 0 ? (badge > 99 ? '99+' : String(badge)) : null
  return (
    <NavLink to={to} end={end} title={collapsed ? (count ? `${label} (${count})` : label) : undefined} aria-label={count ? `${label}, ${count} need attention` : undefined}
      className={({ isActive }) => cn('flex items-center gap-2.5 rounded-lg py-2 text-[0.8438rem] transition-colors', collapsed ? 'justify-center px-0' : 'px-2.5', isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'font-medium text-ink-mid hover:bg-surface-sunken hover:text-ink')}>
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        {icon}
        {collapsed && count && <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad-500 px-1 text-[0.625rem] font-semibold leading-none text-white ring-2 ring-white">{count}</span>}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && count && <span className="ml-auto rounded-full bg-bad-500 px-1.5 py-px text-[0.6875rem] font-semibold leading-4 text-white">{count}</span>}
    </NavLink>
  )
}
/** Alerts link with a live count: triggered custom alerts plus raised system alerts, the same numbers the Alerts page shows. */
function AlertsNavItem({ slug, collapsed }: { slug: string; collapsed?: boolean }) {
  const rules = useAlertRules(slug)
  const sys = useAlerts(slug)
  const n = (rules.data?.filter((r) => r.status.state === 'triggered').length ?? 0) + (sys.data?.filter((a) => a.state === 'raised').length ?? 0)
  return <NavItem collapsed={collapsed} to={`/w/${slug}/monitoring`} icon={<BellRing size={15} />} label="Alerts" badge={n} />
}
const Group = ({ label, children, collapsed }: { label: string; children: ReactNode; collapsed?: boolean }) => (
  <div className="space-y-0.5">
    {collapsed ? <div className="mx-auto my-3 h-px w-6 bg-line" /> : <p className="px-2.5 pb-1.5 pt-5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-mid">{label}</p>}
    {children}
  </div>
)

function WorkspaceSwitcher({ slug, collapsed }: { slug?: string; collapsed?: boolean }) {
  const { data } = useWorkspaces()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const current = data?.find((w) => w.slug === slug)
  const initial = (current?.name ?? 'All')[0]
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} title={collapsed ? current?.name ?? 'All workspaces' : undefined}
        className={cn('flex w-full items-center gap-2.5 rounded-xl border border-line bg-white text-left transition-colors hover:border-brand-200', collapsed ? 'justify-center p-1.5' : 'px-2.5 py-2')}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-violet-500 text-[0.8125rem] font-semibold text-white">{initial}</span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-semibold leading-tight">{current?.name ?? 'All workspaces'}</span>
              <span className="block truncate text-[0.6875rem] text-ink-faint">{current ? current.category : 'Organization view'}</span>
            </span>
            <ChevronsUpDown size={14} className="text-ink-faint" />
          </>
        )}
      </button>
      {open && (
        <div className={cn('absolute z-30 mt-2 max-h-80 w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-pop', collapsed ? 'left-full top-0 ml-3 mt-0' : 'left-0')} onMouseLeave={() => setOpen(false)}>
          <button onClick={() => { setOpen(false); nav('/') }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[0.8125rem] hover:bg-surface-sunken"><LayoutGrid size={14} /> All workspaces</button>
          <div className="my-1 border-t border-line" />
          {data?.map((w) => (
            <button key={w.slug} onClick={() => { setOpen(false); nav(`/w/${w.slug}/home`) }} className={cn('flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[0.8125rem] hover:bg-surface-sunken', w.slug === slug && 'bg-brand-50 text-brand-600')}>
              <span className="truncate">{w.name}</span>
              {w.status === 'draft' ? <Badge>Draft</Badge> : <HealthBadge state={w.health} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AlertsBell({ slug }: { slug: string }) {
  const { data } = useAlerts(slug)
  const ack = useAckAlert(slug)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  const raised = data?.filter((a) => a.state === 'raised') ?? []
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} aria-label={`Alerts (${raised.length})`} className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-white text-ink-soft hover:text-ink">
        <Bell size={15} />
        {raised.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-bad-500" />}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-96 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white shadow-pop max-sm:fixed max-sm:inset-x-3 max-sm:top-[60px] max-sm:mt-0 max-sm:w-auto">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="text-sm font-semibold">Alerts</p>
            <span className="text-xs text-ink-faint">{raised.length} open</span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!data?.length && <p className="px-4 py-6 text-center text-[0.8125rem] text-ink-soft">No alerts. Targets drive pacing alerts, so campaigns without targets stay quiet.</p>}
            {data?.map((a) => (
              <div key={a.id} className={cn('border-b border-line px-4 py-3 last:border-0', a.state !== 'raised' && 'opacity-60')}>
                <div className="flex items-start gap-2">
                  <Badge tone={a.severity === 'critical' ? 'bad' : 'warn'}>{a.kind}</Badge>
                  <p className="flex-1 text-[0.8125rem] font-medium leading-snug">{a.title}</p>
                </div>
                <p className="mt-1 text-xs text-ink-soft">{a.detail}</p>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <span className="text-ink-faint">{fmtDateTime(a.raisedAt)}</span>
                  {a.campaignId && <Link onClick={() => setOpen(false)} to={`/w/${slug}/campaigns?campaign=${a.campaignId}`} className="font-medium text-ink underline decoration-brand-200 decoration-2 underline-offset-4 hover:decoration-brand-500">Open campaign</Link>}
                  {a.kind === 'data' && <Link onClick={() => setOpen(false)} to={`/w/${slug}/datahub`} className="font-medium text-ink underline decoration-brand-200 decoration-2 underline-offset-4 hover:decoration-brand-500">Open DataHub</Link>}
                  {a.state === 'raised' && <button onClick={() => ack.mutate(a.id)} className="ml-auto font-medium text-ink-soft hover:text-ink">Acknowledge</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Workspace-wide data health, always in the top bar so it reads the same on every page. */
function DataStatus({ slug }: { slug: string }) {
  const { data } = useHealth(slug)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [open])
  if (!data) return <span className="h-8 w-40 animate-pulse rounded-xl bg-surface-sunken" />
  const problems = data.accounts.filter((a) => a.state !== 'ok')
  const healthy = data.accounts.length - problems.length
  const level = problems.some((p) => p.state === 'error') ? 'bad' : problems.length ? 'warn' : 'good'
  const through = data.dataThrough ? fmtDate(data.dataThrough, { day: 'numeric', month: 'short' }) : 'No data yet'
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`Data health: data through ${through}, ${healthy} of ${data.accounts.length} accounts healthy`}
        className={cn('flex h-8 items-center gap-2 rounded-xl px-2.5 text-[0.7812rem] font-medium transition-colors',
          level === 'bad' ? 'bg-bad-50 text-bad-700 hover:bg-bad-50/70' : level === 'warn' ? 'bg-warn-50 text-warn-700 hover:bg-warn-50/70' : 'text-ink-soft hover:bg-surface-sunken')}>
        <span className={cn('h-2 w-2 shrink-0 rounded-full', level === 'bad' ? 'bg-bad-500' : level === 'warn' ? 'bg-warn-500' : 'bg-good-500')} />
        <span className="hidden xl:inline">Data through {through}</span>
        <span className="hidden xl:inline opacity-50">·</span>
        <span className="tabular">{healthy}/{data.accounts.length}<span className="hidden sm:inline"> healthy</span></span>
        <ChevronDown size={13} className={cn('opacity-60 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="dialog" aria-label="Data health" className="absolute right-0 z-40 mt-2 w-80 rounded-2xl bg-white shadow-pop max-sm:fixed max-sm:inset-x-3 max-sm:top-[60px] max-sm:mt-0 max-sm:w-auto">
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Data through {data.dataThrough ? fmtDate(data.dataThrough, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</p>
            <p className="mt-0.5 text-xs text-ink-soft">{healthy} of {data.accounts.length} accounts healthy. Every number in this workspace reads from these accounts.</p>
          </div>
          <ul className="max-h-72 overflow-y-auto py-1.5">
            {data.accounts.map((a) => (
              <li key={a.id} className="flex items-start gap-2.5 px-4 py-2 text-[0.8125rem]">
                <ProviderDot provider={a.provider} className="mt-1.5" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{a.name}</span>
                  {a.state !== 'ok' && a.reason && <span className="block text-xs text-ink-soft">{REASON_LABEL[a.reason] ?? a.reason}</span>}
                </span>
                <span className={cn('shrink-0 text-xs font-medium', a.state === 'ok' ? 'text-good-700' : a.state === 'error' ? 'text-bad-700' : a.state === 'no_data' ? 'text-nodata-500' : 'text-warn-700')}>{HEALTH_LABEL[a.state]}</span>
              </li>
            ))}
            {!data.accounts.length && <li className="px-4 py-4 text-center text-[0.8125rem] text-ink-soft">No accounts connected yet.</li>}
          </ul>
          <div className="border-t border-line px-4 py-2.5">
            <Link to={`/w/${slug}/datahub`} onClick={() => setOpen(false)} className="text-[0.8125rem] font-semibold text-brand-600 hover:text-brand-700">{problems.length ? 'Fix in DataHub →' : 'Open DataHub →'}</Link>
          </div>
        </div>
      )}
    </div>
  )
}

function PersonaSwitcher() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [open])
  const current = getMockUserId()
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
        className="flex h-8 items-center gap-2 rounded-xl pl-0.5 pr-1.5 hover:bg-surface-sunken">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-[0.75rem] font-semibold text-white">{me?.user.avatarInitials}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-[0.7812rem] font-medium text-ink">{me?.user.name ?? '…'}</span>
          <span className="block text-[0.6875rem] text-ink-faint">{me?.roles[0]?.name ?? ''}</span>
        </span>
        <ChevronDown size={14} className={cn('text-ink-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white p-2 shadow-pop">
          <p className="px-3 pb-1 pt-2 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ink-faint">Demo: view as</p>
          {PERSONAS.map((p) => {
            const [name, role] = p.label.split(' — ')
            return (
              <button key={p.userId} role="menuitemradio" aria-checked={p.userId === current}
                onClick={() => { setOpen(false); if (p.userId !== current) { setMockUserId(p.userId); qc.clear(); nav('/') } }}
                className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left', p.userId === current ? 'bg-brand-50' : 'hover:bg-surface-sunken')}>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg text-[0.6875rem] font-semibold', p.userId === current ? 'bg-brand-500 text-white' : 'bg-surface-sunken text-ink-soft')}>{name.slice(0, 2).toUpperCase()}</span>
                <span className="min-w-0 leading-tight"><span className="block text-[0.8125rem] font-medium text-ink">{name}</span><span className="block truncate text-[0.6875rem] text-ink-faint">{role}</span></span>
              </button>
            )
          })}
          <div className="my-1 h-px bg-line" />
          <Link to="/settings/users" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-[0.8125rem] text-ink-soft hover:bg-surface-sunken hover:text-ink"><Settings size={14} /> Account settings</Link>
        </div>
      )}
    </div>
  )
}

const SECTION: [RegExp, string][] = [
  [/\/reports\/builder/, 'Report builder'], [/\/reports/, 'Reports'], [/\/analytics/, 'Analytics'], [/\/campaigns/, 'Campaigns'],
  [/\/insights/, 'Insights'], [/\/monitoring/, 'Alerts'], [/\/datahub/, 'DataHub'], [/\/home/, 'Overview'], [/^\/settings/, 'Settings'], [/^\/new/, 'New workspace'],
]
function Crumbs({ slug }: { slug?: string }) {
  const loc = useLocation()
  const { data } = useWorkspaces()
  const ws = data?.find((w) => w.slug === slug)
  const page = SECTION.find(([re]) => re.test(loc.pathname))?.[1] ?? 'All workspaces'
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[0.8438rem]">
      {ws && <span className="hidden min-w-0 items-center gap-1.5 sm:flex"><Link to={`/w/${ws.slug}/home`} className="truncate text-ink-soft hover:text-ink">{ws.name}</Link><ChevronRight size={13} className="shrink-0 text-ink-faint" /></span>}
      {ws && /\/reports\/builder/.test(loc.pathname) && <span className="hidden min-w-0 items-center gap-1.5 sm:flex"><Link to={`/w/${ws.slug}/reports`} className="truncate text-ink-soft hover:text-ink">Reports</Link><ChevronRight size={13} className="shrink-0 text-ink-faint" /></span>}
      <span className="truncate font-medium text-ink">{page}</span>
    </nav>
  )
}

export function AppShell() {
  const { slug: routeSlug } = useParams()
  const loc = useLocation()
  const can = useCan()
  const carry = useCarryParams()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(RAIL_KEY) === '1' } catch { return false } })
  const toggleRail = () => setCollapsed((v) => { try { localStorage.setItem(RAIL_KEY, v ? '0' : '1') } catch { /* ignore */ } return !v })
  const slug = routeSlug ?? (loc.pathname.startsWith('/settings') ? lastWs() ?? undefined : undefined)
  useEffect(() => { if (routeSlug) rememberWs(routeSlug) }, [routeSlug])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((v) => !v) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const [navOpen, setNavOpen] = useState(false)
  // Close the mobile drawer on navigation, and whenever we grow back to desktop.
  const [lastPath, setLastPath] = useState(loc.pathname)
  if (lastPath !== loc.pathname) { setLastPath(loc.pathname); setNavOpen(false) }
  useEffect(() => {
    if (!navOpen) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [navOpen])
  const show = (p: PermissionKey) => !!slug && can(p, slug)
  const showCampaigns = CAMPAIGNS_PAGE_PERMS.some(show)
  const base = `/w/${slug}`
  // The icon rail is a desktop affordance; the mobile drawer always shows labels.
  const c = desktop && collapsed
  const drawerOpen = !desktop && navOpen

  return (
    <div className="h-full bg-white">
      <div className="flex h-full overflow-hidden bg-white">
      {drawerOpen && <div className="fixed inset-0 z-40 bg-[#14162B]/25 backdrop-blur-[2px] lg:hidden" onClick={() => setNavOpen(false)} aria-hidden />}
      <aside id="app-nav" aria-label="Main navigation"
        className={cn('flex shrink-0 flex-col border-r border-line bg-white pb-5',
          'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:w-[17rem] max-lg:px-4 max-lg:shadow-sheet max-lg:transition-transform max-lg:duration-200',
          drawerOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full max-lg:shadow-none',
          'lg:transition-[width] lg:duration-200', c ? 'lg:w-[4.5rem] lg:px-3' : 'lg:w-[15.5rem] lg:px-4')}>
        {/* Same 56px as the top bar so the two tiers line up across the frame. */}
        <div className={cn('mb-3 flex h-[56px] shrink-0 items-center', c ? 'justify-center' : 'justify-between pl-1.5')}>
          {!c && (
            <Link to="/" className="flex items-center gap-2" aria-label="Admind home">
              <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500"><span className="h-2.5 w-2.5 rounded-full bg-white" /></span>
              <span className="text-[1.25rem] font-semibold tracking-tight text-ink">admind</span>
            </Link>
          )}
          {desktop ? (
            <button onClick={toggleRail} className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint hover:bg-surface-sunken hover:text-ink" aria-label={c ? 'Expand sidebar' : 'Collapse sidebar'}>
              {c ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
            </button>
          ) : (
            <button onClick={() => setNavOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint hover:bg-surface-sunken hover:text-ink" aria-label="Close menu"><X size={16} /></button>
          )}
        </div>
        <WorkspaceSwitcher slug={slug} collapsed={c} />
        <nav className="mt-2 flex-1 overflow-y-auto overflow-x-visible pl-3 -ml-3">
          {slug ? (
            <>
              <div className="mt-4 space-y-1">{show('nav.home') && <NavItem collapsed={c} to={`${base}/home`} icon={<Home size={15} />} label="Overview" />}</div>
              {(show('nav.analytics') || showCampaigns) && (
                <Group label="Marketing" collapsed={c}>
                  {show('nav.analytics') && <NavItem collapsed={c} to={`${base}/analytics${carry}`} icon={<BarChart3 size={15} />} label="Analytics" />}
                  {showCampaigns && <NavItem collapsed={c} to={`${base}/campaigns${carry}`} icon={<Megaphone size={15} />} label="Campaigns" />}
                </Group>
              )}
              {(show('analytics.insights.view') || show('nav.analytics')) && (
                <Group label="Intelligence" collapsed={c}>
                  {show('analytics.insights.view') && <NavItem collapsed={c} to={`${base}/insights${carry}`} icon={<Zap size={15} />} label="Insights" />}
                  {show('nav.analytics') && slug && <AlertsNavItem slug={slug} collapsed={c} />}
                </Group>
              )}
              {show('nav.reports') && (
                <Group label="Reports" collapsed={c}>
                  <NavItem collapsed={c} to={`${base}/reports${carry}`} end icon={<FileText size={15} />} label="Reports" />
                  <NavItem collapsed={c} to={`${base}/reports/builder${carry}`} icon={<Table2 size={15} />} label="Report builder" />
                </Group>
              )}
              {(show('nav.datahub') || can('nav.settings')) && (
                <Group label="Configure" collapsed={c}>
                  {show('nav.datahub') && <NavItem collapsed={c} to={`${base}/datahub`} icon={<Database size={15} />} label="DataHub" />}
                  {can('nav.settings') && <NavItem collapsed={c} to="/settings" icon={<Settings size={15} />} label="Settings" />}
                </Group>
              )}
            </>
          ) : (
            <Group label="Organization" collapsed={c}>
              <NavItem collapsed={c} to="/" end icon={<LayoutGrid size={15} />} label="All workspaces" />
              {can('nav.settings') && <NavItem collapsed={c} to="/settings" icon={<Settings size={15} />} label="Settings" />}
            </Group>
          )}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-paper">
          {/* Global utility bar: where you are + things that are the same on every page. Page controls live in each page's header. */}
          <header className="flex h-[56px] shrink-0 items-center gap-2 border-b border-line bg-white px-3 sm:gap-3 sm:px-6">
            <button onClick={() => setNavOpen(true)} aria-label="Open menu" aria-controls="app-nav" aria-expanded={drawerOpen} className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-sunken hover:text-ink lg:hidden"><Menu size={18} /></button>
            <Crumbs slug={routeSlug} />
            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              {routeSlug && <DataStatus slug={routeSlug} />}
              <button onClick={() => setPaletteOpen(true)} className="hidden h-8 w-56 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-white px-3 text-[0.8125rem] text-ink-faint hover:border-brand-200 md:flex">
                <Search size={14} className="shrink-0" /> Search or ask Admind
                <span className="ml-auto inline-flex items-center gap-0.5 rounded-md bg-surface-sunken px-1.5 text-[0.6562rem] leading-5"><Sparkles size={10} />⌘K</span>
              </button>
              <button onClick={() => setPaletteOpen(true)} aria-label="Search or ask Admind" className="flex h-8 w-8 items-center justify-center rounded-xl border border-line text-ink-soft hover:text-ink md:hidden"><Search size={14} /></button>
              {routeSlug && <AlertsBell slug={routeSlug} />}
              <div className="mx-1 hidden h-6 w-px bg-line sm:block" />
              <PersonaSwitcher />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[105rem] px-4 pb-10 sm:px-6 md:pt-2"><Outlet /></div>
          </main>
      </div>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} slug={routeSlug} />
    </div>
  )
}

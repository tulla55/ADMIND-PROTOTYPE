import { forwardRef, useEffect, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { create } from 'zustand'
import { cn } from '@/lib/cn'

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const variants: Record<Variant, string> = {
  primary: 'bg-brand-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_1px_2px_rgba(16,24,40,0.08)] hover:bg-brand-600 disabled:bg-brand-500/40 disabled:shadow-none',
  secondary: 'bg-white text-ink border border-line shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-surface-muted disabled:text-ink-faint',
  ghost: 'text-ink-soft hover:bg-surface-sunken hover:text-ink',
  danger: 'bg-white text-bad-700 border border-bad-500/30 hover:bg-bad-50',
}
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }>(
  ({ className, variant = 'secondary', size = 'md', ...p }, ref) => (
    <button ref={ref} className={cn('inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-colors disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40', size === 'sm' ? 'h-8 px-2.5 text-[0.7812rem]' : 'h-9 px-3.5 text-[0.8125rem]', variants[variant], className)} {...p} />
  ),
)

// ---------- Card ----------
export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-panel bg-white shadow-card', className)} {...p}>{children}</div>
}
export function CardHeader({ title, subtitle, actions, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-6 pt-5', className)}>
      <div className="min-w-0">
        <h3 className="text-[1rem] font-semibold leading-snug text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[0.8125rem] text-ink-soft">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

// ---------- Badge ----------
type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'brand' | 'nodata'
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-ink-soft', good: 'bg-good-50 text-good-700', warn: 'bg-warn-50 text-warn-700',
  bad: 'bg-bad-50 text-bad-700', brand: 'bg-brand-50 text-brand-700', nodata: 'bg-nodata-50 text-nodata-500',
}
export function Badge({ tone = 'neutral', children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

// ---------- Inputs ----------
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(({ className, invalid, ...p }, ref) => (
  <input ref={ref} className={cn('h-9 w-full rounded-xl border bg-white px-3 text-sm outline-none placeholder:text-ink-faint focus:ring-2 focus:ring-brand-500/30', invalid ? 'border-bad-500' : 'border-line focus:border-brand-500', className)} {...p} />
))
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn('h-9 rounded-xl border border-line bg-white px-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30', className)} {...p} />
))
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[0.8125rem] font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-bad-700">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-faint">{hint}</span> : null}
    </label>
  )
}
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', checked ? 'bg-good-500' : 'bg-[#D9DAE6]')}>
      <span className={cn('inline-block h-4 w-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[1.125rem]' : 'translate-x-0.5')} />
    </button>
  )
}
export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className={cn('inline-flex items-center rounded-xl border border-line bg-white p-0.5', size === 'sm' && 'h-9')}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cn('rounded-lg font-medium transition-colors', size === 'sm' ? 'h-full px-2.5 text-[0.7812rem]' : 'px-2.5 py-1 text-[0.8125rem]', o.value === value ? 'bg-brand-50 text-brand-600' : 'text-ink-soft hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- Skeleton ----------
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-surface-sunken', className)} />

// ---------- Tabs (route-driven) ----------
export function TabNav({ tabs }: { tabs: { to: string; label: string; hidden?: boolean; end?: boolean }[] }) {
  return (
    <nav className="flex h-full gap-1 overflow-x-auto overflow-y-hidden">
      {tabs.filter((t) => !t.hidden).map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end}
          className={({ isActive }) => cn('flex h-full items-center whitespace-nowrap border-b-2 px-4 text-[0.875rem] transition-colors', isActive ? 'border-brand-500 font-semibold text-brand-600' : 'border-transparent text-ink-soft hover:border-line hover:text-ink')}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Same look as TabNav, for tabs that switch local state instead of routes. */
export function TabBar<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="flex h-full gap-1 overflow-x-auto overflow-y-hidden">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}
          className={cn('flex h-full items-center gap-2 whitespace-nowrap border-b-2 px-4 text-[0.875rem] transition-colors', t.value === value ? 'border-brand-500 font-semibold text-brand-600' : 'border-transparent text-ink-soft hover:border-line hover:text-ink')}>
          {t.label}
          {t.count !== undefined && <span className={cn('rounded-full px-1.5 text-[0.6875rem] font-medium', t.value === value ? 'bg-brand-50' : 'bg-surface-sunken')}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

// ---------- Sheet & Dialog ----------
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
}
export function Sheet({ open, onClose, children, width = 'max-w-3xl', title }: { open: boolean; onClose: () => void; children: ReactNode; width?: string; title: string }) {
  useEscape(open, onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-[#14162B]/15 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn('relative flex h-full w-full flex-col bg-canvas shadow-sheet', width)}>{children}</div>
    </div>,
    document.body,
  )
}
export function Dialog({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(open, onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-[#14162B]/20 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn("relative w-full rounded-panel bg-white shadow-pop", wide ? "max-w-3xl" : "max-w-lg")}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-ink-soft hover:bg-surface-sunken" aria-label="Close"><X size={16} /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ---------- Toasts ----------
interface Toast { id: number; title: string; body?: string; tone?: 'good' | 'bad' | 'neutral'; action?: { label: string; href: string } }
const useToasts = create<{ list: Toast[]; push: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void }>((set) => ({
  list: [],
  push: (t) => {
    const id = Date.now() + Math.random()
    set((s) => ({ list: [...s.list, { ...t, id }] }))
    setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), 6000)
  },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
}))
export const toast = (t: Omit<Toast, 'id'>) => useToasts.getState().push(t)
export function Toaster() {
  const { list, drop } = useToasts()
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
      {list.map((t) => (
        <div key={t.id} className={cn('rounded-2xl border bg-white px-4 py-3 shadow-pop', t.tone === 'bad' ? 'border-bad-500/40' : t.tone === 'good' ? 'border-good-500/40' : 'border-line')}>
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium">{t.title}</p>
            <button onClick={() => drop(t.id)} className="text-ink-faint hover:text-ink" aria-label="Dismiss"><X size={14} /></button>
          </div>
          {t.body && <p className="mt-0.5 text-[0.8125rem] text-ink-soft">{t.body}</p>}
          {t.action && <a href={t.action.href} download className="mt-1.5 inline-block text-[0.8125rem] font-medium text-ink underline decoration-marker decoration-2 underline-offset-4 hover:decoration-ink">{t.action.label}</a>}
        </div>
      ))}
    </div>
  )
}

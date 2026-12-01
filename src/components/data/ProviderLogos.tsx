import type { CSSProperties } from 'react'
import { siGoogleads, siGoogleanalytics, siGooglesearchconsole, siMeta, siTiktok } from 'simple-icons'
import type { ProviderKey } from '@/api/types'
import { PROVIDER_LABEL } from '@/lib/format'
import { cn } from '@/lib/cn'

// scale = mark size as a share of the circle; dx/dy nudge it (px) so the marks look evenly centred.
type Logo = { path: string; hex: string; scale?: number; dx?: number; dy?: number }
const ICONS: Partial<Record<ProviderKey, Logo>> = {
  meta: { ...siMeta, scale: 0.62 },
  google_ads: { ...siGoogleads, scale: 0.56 },
  tiktok: siTiktok,
  ga4: { ...siGoogleanalytics, scale: 0.5, dx: -0.5, dy: -0.5 },
  gsc: { ...siGooglesearchconsole, scale: 0.52 },
}
const DEFAULT_SCALE = 0.58

/** Round, overlapping platform logos with the platform names beside them. */
export function ProviderLogos({ providers, size = 26, max = 4, className }: { providers: ProviderKey[]; size?: number; max?: number; className?: string }) {
  if (!providers.length) return null
  const shown = providers.slice(0, max)
  const extra = providers.length - shown.length
  const names = providers.map((p) => PROVIDER_LABEL[p] ?? p).join(', ')
  // The visible text is short: two names, then "+N". The full list stays in the label and tooltips.
  const label = (p: ProviderKey) => PROVIDER_LABEL[p] ?? p
  const shortNames = providers.length > 2 ? `${providers.slice(0, 2).map(label).join(', ')} +${providers.length - 2}` : names
  const circle = 'relative flex shrink-0 items-center justify-center rounded-full border border-line'
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div role="img" aria-label={`Connected: ${names}`} className="flex shrink-0 items-center">
        {shown.map((p, i) => {
          const icon = ICONS[p]
          const dark = p === 'tiktok'
          return (
            <span key={p} style={{ width: size, height: size, '--z': shown.length - i } as CSSProperties}
              className={cn('group/logo relative shrink-0 [z-index:var(--z)] hover:[z-index:50]', i > 0 && '-ml-1')}>
              <span className={cn(circle, 'h-full w-full ring-white transition-transform duration-200 ease-out group-hover/logo:-translate-y-0.5 group-hover/logo:scale-[1.18]', i > 0 && 'ring-[1.5px]', dark ? 'bg-black' : 'bg-white')}>
                {icon ? (
                  <svg viewBox="0 0 24 24" width={size * (icon.scale ?? DEFAULT_SCALE)} height={size * (icon.scale ?? DEFAULT_SCALE)} aria-hidden
                    style={{ display: 'block', transform: `translate(${icon.dx ?? 0}px, ${icon.dy ?? 0}px)` }} fill={dark ? '#fff' : `#${icon.hex}`}><path d={icon.path} /></svg>
                ) : (
                  <span aria-hidden className="text-[0.6875rem] font-semibold text-ink-soft">{label(p)[0]}</span>
                )}
              </span>
              <span aria-hidden className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-medium text-white opacity-0 shadow-pop transition duration-150 group-hover/logo:translate-y-0 group-hover/logo:opacity-100">{label(p)}</span>
            </span>
          )
        })}
        {extra > 0 && (
          <span title={providers.slice(max).map(label).join(', ')} style={{ width: size, height: size, '--z': 0 } as CSSProperties}
            className={cn(circle, '-ml-1 ring-[1.5px] ring-white bg-surface-sunken text-[0.6875rem] font-semibold text-ink-soft [z-index:var(--z)]')}>+{extra}</span>
        )}
      </div>
      <span title={names} className="min-w-0 truncate text-[0.6875rem] text-ink-faint">{shortNames}</span>
    </div>
  )
}

import { useSyncExternalStore } from 'react'

/** Matches Tailwind's `lg` breakpoint. Below it the sidebar becomes an off-canvas drawer. */
export const DESKTOP_QUERY = '(min-width: 1024px)'

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

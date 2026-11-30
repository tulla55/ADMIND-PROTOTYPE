/** @type {import('tailwindcss').Config} */
// Admind: lavender backdrop, one white app frame, hairline-bordered cards, a single green accent, Inter type.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Inter Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        // One full shade darker than v6: soft ≈ 8:1, faint ≈ 6:1 on white, so secondary copy holds up on dim office monitors.
        ink: { DEFAULT: '#14162B', mid: '#33364B', soft: '#4B4F66', faint: '#5E6278' },
        line: '#E9EAF0',
        paper: '#F8F9FB',
        canvas: '#E7ECE8',
        // "marker" is kept as a token name so older classes still resolve; it is the green accent now.
        marker: { DEFAULT: '#15965F', soft: '#E8F5EE' },
        surface: { DEFAULT: '#ffffff', muted: '#F8F9FB', sunken: '#F2F3F7' },
        brand: { 50: '#EAF6EF', 100: '#D3EDDF', 200: '#A8DBBF', 500: '#15965F', 600: '#107F50', 700: '#0C6640' },
        violet: { 50: '#EEF6E4', 100: '#DCEDC8', 500: '#7DB342', 700: '#55801F' },
        good: { 50: '#E9F8EF', 500: '#2FB36E', 700: '#1E8A52' },
        warn: { 50: '#FFF4E3', 500: '#F0A23A', 700: '#B26E12' },
        bad: { 50: '#FDECEC', 500: '#EE5D5D', 700: '#C43B3B' },
        nodata: { 50: '#EEEFF4', 500: '#676B85' },
        meta: '#1877f2', google: '#ea4335', tiktok: '#22253F', ga4: '#f59e0b', gsc: '#10b981', eskimi: '#7B5CF5',
      },
      borderRadius: {
        sm: '0.09375rem', DEFAULT: '0.1875rem', md: '0.28125rem', lg: '0.5rem',
        xl: '0.5rem', '2xl': '0.5rem', '3xl': '0.75rem', panel: '10px',
      },
      boxShadow: {
        card: '0 0 0 1px #E9EAF0, 0 1px 2px rgba(16,24,40,0.04)',
        // Primary KPIs sit one step above ordinary cards so the top of a page has an anchor.
        kpi: '0 0 0 1px #E1E3EB, 0 1px 2px rgba(16,24,40,0.05), 0 8px 20px -12px rgba(20,22,43,0.22)',
        pop: '0 2px 6px rgba(34,37,63,0.05), 0 24px 48px -16px rgba(34,37,63,0.18)',
        sheet: '-24px 0 60px -20px rgba(34,37,63,0.25)',
      },
    },
  },
  plugins: [],
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Button, Dialog } from '@/components/ui'
import { useCarryParams } from '@/lib/filters'
import { REPORT_TYPES } from './reportTypes'
import type { ReportType } from '@/api/types'

/** Step 1 of the report builder: pick a report type and name it. */
export function NewReportDialog({ slug, open, onClose }: { slug: string; open: boolean; onClose: () => void }) {
  const [type, setType] = useState<ReportType>('paid_media')
  const [name, setName] = useState('')
  const nav = useNavigate()
  const carry = useCarryParams()
  const go = () => {
    const sp = new URLSearchParams(carry.replace(/^\?/, ''))
    sp.set('type', type)
    if (name.trim()) sp.set('name', name.trim())
    onClose()
    nav(`/w/${slug}/reports/builder?${sp.toString()}`)
  }
  return (
    <Dialog open={open} onClose={onClose} title="Choose report type" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Next</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {REPORT_TYPES.map((t) => (
          <button key={t.key} type="button" onClick={() => setType(t.key)} onDoubleClick={go}
            className={cn('relative flex flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-all', type === t.key ? 'border-transparent bg-white shadow-pop ring-1 ring-brand-100' : 'border-line bg-surface-muted hover:bg-white')}>
            <span className={cn('absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full border', type === t.key ? 'border-brand-500' : 'border-[#D9DAE6]')}>{type === t.key && <span className="h-2 w-2 rounded-full bg-brand-500" />}</span>
            <span className={cn('flex h-9 w-9 items-center justify-center rounded-full', type === t.key ? 'bg-brand-50 text-brand-600' : 'bg-white text-ink-soft')}>{t.icon}</span>
            <span>
              <span className="block text-[0.875rem] font-semibold">{t.label}</span>
              <span className="mt-0.5 block text-[0.75rem] leading-snug text-ink-soft">{t.blurb}</span>
            </span>
          </button>
        ))}
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} placeholder="Name report…" aria-label="Report name"
        className="mt-6 w-full bg-transparent text-[1.25rem] text-ink outline-none placeholder:text-ink-faint" />
    </Dialog>
  )
}

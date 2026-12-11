'use client'

import { Bell, Flame, LockKeyhole, Sparkles, Waves } from 'lucide-react'
import { TF_LABEL, type Tf } from '@/lib/xau/constants'
import { utcTime } from '@/lib/xau/format'
import type { TerminalAlert } from '@/lib/xau/types'
import { cn } from '@/lib/utils'

export function AlertFeedStrip({ alerts, onSelectTf }: { alerts: TerminalAlert[]; onSelectTf: (tf: Tf) => void }) {
  if (!alerts.length) return null
  const recent = alerts.slice(0, 4)
  return (
    <div className="flex items-center gap-2 overflow-x-auto rounded-md border border-border bg-card/90 px-3 py-1.5" aria-label="Live signal and order-flow alerts">
      <span className="flex shrink-0 items-center gap-1.5 font-mono text-[9px] font-semibold tracking-wider text-primary">
        <Bell className="size-3" aria-hidden="true" />
        LIVE WIRE
      </span>
      <span className="h-3.5 border-l border-border" />
      <div className="flex items-center gap-2">
        {recent.map(a => {
          const Icon = a.kind === 'LOCK' ? LockKeyhole : a.kind === 'WHALE' ? Flame : a.kind === 'SWEEP' ? Waves : Sparkles
          const cls =
            a.tone === 'bull'
              ? 'border-positive/35 bg-positive/8 text-positive'
              : a.tone === 'bear'
                ? 'border-negative/35 bg-negative/8 text-negative'
                : 'border-primary/35 bg-primary/8 text-primary'
          const inner = (
            <>
              <Icon className="size-2.5 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{a.title}</span>
              <span className="hidden text-muted-foreground md:inline">· {a.detail}</span>
              <span className="text-muted-foreground/80">{utcTime(a.ts)}</span>
            </>
          )
          return a.tf ? (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelectTf(a.tf!)}
              title={`Focus ${TF_LABEL[a.tf]}`}
              className={cn('inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[9px] transition-opacity hover:opacity-85', cls)}
            >
              {inner}
            </button>
          ) : (
            <span key={a.id} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[9px]', cls)}>
              {inner}
            </span>
          )
        })}
      </div>
    </div>
  )
}

'use client'

import { Clock, Compass, Users } from 'lucide-react'
import type { EngineSnapshot } from '@/lib/xau/engine'
import { num, px, SYNCING } from '@/lib/xau/format'
import type { SessionRange } from '@/lib/xau/types'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

function SessionRow({ name, hours, range }: { name: string; hours: string; range: SessionRange }) {
  return (
    <div className="flex items-center justify-between gap-2 py-2 text-[10px]">
      <div>
        <div className="font-medium text-foreground">{name}</div>
        <div className="font-mono text-[8px] text-muted-foreground">{hours}</div>
      </div>
      <div className="text-right font-mono tabular-nums">
        <div>
          <span className="text-foreground">{px(range.high, 1)}</span>
          <span className="mx-1 text-muted-foreground">/</span>
          <span className="text-foreground">{px(range.low, 1)}</span>
        </div>
        <div className="mt-0.5 flex justify-end gap-1 text-[8px]">
          {range.sweptHigh && <span className="rounded bg-negative/15 px-1 text-negative">SWEPT H</span>}
          {range.sweptLow && <span className="rounded bg-positive/15 px-1 text-positive">SWEPT L</span>}
          {!range.sweptHigh && !range.sweptLow && <span className="text-muted-foreground">INTACT</span>}
        </div>
      </div>
    </div>
  )
}

export function SessionSentimentPanel({ s }: { s: EngineSnapshot }) {
  const ses = s.sessions
  const ls = s.longShort
  return (
    <Panel
      title="Gold sessions · killzones & crowd L/S"
      icon={<Compass className="size-3.5" />}
      action={
        <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[8px]', ses.isKillzone ? 'border-primary/50 bg-primary/15 text-primary' : 'border-border text-muted-foreground')}>
          {ses.isKillzone ? 'KILLZONE ACTIVE' : ses.volatilityTag}
        </span>
      }
    >
      <div className="border-b border-border bg-secondary/20 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold text-primary">{ses.activeLabel}</span>
          <span className="flex items-center gap-1 font-mono text-[9px] text-muted-foreground">
            <Clock className="size-3" aria-hidden="true" />
            {ses.nextEvent}
          </span>
        </div>
      </div>

      <div className="divide-y divide-border px-4">
        <SessionRow name="Asian Session" hours="00:00 – 08:00 UTC" range={ses.asian} />
        <SessionRow name="London Session" hours="08:00 – 16:00 UTC" range={ses.london} />
        <SessionRow name="New York Session" hours="13:00 – 21:00 UTC" range={ses.newYork} />
      </div>

      {/* OKX Account Long/Short Sentiment Ratio */}
      <div className="mt-auto border-t border-border px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-[9px]">
          <span className="flex items-center gap-1 text-muted-foreground">
            <Users className="size-3 text-primary" aria-hidden="true" />
            OKX XAU Account Long/Short Ratio
          </span>
          <span className="font-mono text-foreground">
            {ls ? `${ls.ratio.toFixed(2)} (${num(ls.deltaRatio, 2, true)})` : SYNCING}
          </span>
        </div>
        <div className="flex h-2 overflow-hidden rounded-full bg-negative/40">
          <div className="h-full bg-positive transition-[width] duration-300" style={{ width: `${ls?.longPct ?? 50}%` }} />
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px]">
          <span className="text-positive">{ls ? `${ls.longPct.toFixed(1)}% Long` : '—'}</span>
          <span className="text-muted-foreground">
            {ls ? (ls.ratio >= 1.8 ? 'Crowded Long (Contrarian Bear)' : ls.ratio <= 0.7 ? 'Crowded Short (Contrarian Bull)' : 'Balanced Crowd') : ''}
          </span>
          <span className="text-negative">{ls ? `${ls.shortPct.toFixed(1)}% Short` : '—'}</span>
        </div>
      </div>
    </Panel>
  )
}

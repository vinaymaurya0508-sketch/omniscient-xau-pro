'use client'

import { Flame, LockKeyhole } from 'lucide-react'
import { TFS, TF_LABEL, type Tf } from '@/lib/xau/constants'
import { dirTone, pct, SYNCING } from '@/lib/xau/format'
import type { Consensus } from '@/lib/xau/scalp-cards'
import type { ScalpCard } from '@/lib/xau/types'
import { cn } from '@/lib/utils'

export function ConsensusBar({
  consensus,
  cards,
  active,
  onSelect,
}: {
  consensus: Consensus
  cards: Record<Tf, ScalpCard>
  active: Tf
  onSelect: (tf: Tf) => void
}) {
  const ready = consensus.ready_tfs > 0
  const dir = consensus.global_dir
  const hot = consensus.hottest_tf ? cards[consensus.hottest_tf] : null

  return (
    <section
      aria-label="8-timeframe consensus and setup scanner"
      className="flex flex-col gap-3 rounded-md border border-border bg-card p-3 xl:flex-row xl:items-center xl:gap-5"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <div className="eyebrow">8-TF CLOSE CONSENSUS</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={cn('font-mono text-xl font-semibold tabular-nums', dirTone(dir))}>
              {ready ? `${consensus.global_aligned_count}/8` : SYNCING}
            </span>
            <span className="text-[10px] text-muted-foreground">
              aligned {ready && dir !== 'NEUTRAL' && <span className={dirTone(dir)}>{dir}</span>}
            </span>
          </div>
        </div>

        <div className="border-l border-border pl-4">
          <div className="text-[8px] tracking-wider text-muted-foreground uppercase">WEIGHTED AGREE</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {ready ? pct(consensus.global_signal_agreement_pct) : SYNCING}
          </div>
        </div>

        <div className="hidden border-l border-border pl-4 font-mono text-[10px] sm:block">
          <div className="text-positive">{consensus.bull_tfs} bull</div>
          <div className="text-negative">{consensus.bear_tfs} bear</div>
        </div>

        {hot && (
          <button
            type="button"
            onClick={() => onSelect(hot.tf)}
            className={cn(
              'hidden items-center gap-2 rounded border px-2.5 py-1.5 text-left transition-colors sm:flex',
              hot.is_locked
                ? 'border-positive/40 bg-positive/10 hover:bg-positive/15'
                : 'border-primary/35 bg-primary/8 hover:bg-primary/14',
            )}
          >
            {hot.is_locked ? (
              <LockKeyhole className="size-3.5 shrink-0 text-positive" aria-hidden="true" />
            ) : (
              <Flame className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <div className="font-mono">
              <div className="text-[8px] tracking-wider text-muted-foreground uppercase">
                {hot.is_locked ? `${consensus.locked_count} ACTIVE LOCK${consensus.locked_count > 1 ? 'S' : ''}` : 'CLOSEST SETUP'}
              </div>
              <div className="text-[10px] font-semibold text-foreground">
                {TF_LABEL[hot.tf]}{' '}
                <span className={dirTone(hot.locked_signal?.direction ?? hot.closed_dir)}>
                  {hot.locked_signal?.direction ?? hot.closed_dir}
                </span>{' '}
                · {hot.is_locked ? pct(hot.locked_signal?.locked_agreement_pct) : `${hot.gates_passed}/8 gates`}
              </div>
            </div>
          </button>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 xl:flex-1">
        {TFS.map(tf => {
          const card = cards[tf]
          const d = card.locked_signal?.direction ?? card.closed_dir
          const gateRatio = card.gates.length ? (card.gates_passed / card.gates.length) * 100 : 0
          return (
            <button
              key={tf}
              type="button"
              onClick={() => onSelect(tf)}
              aria-pressed={active === tf}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded border px-1.5 pt-1.5 pb-1 transition-colors',
                active === tf
                  ? 'border-primary/60 bg-primary/10'
                  : card.is_locked
                    ? 'border-positive/40 bg-positive/5 hover:border-positive/60'
                    : 'border-border hover:border-primary/35',
              )}
            >
              <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                {TF_LABEL[tf]}
                {card.is_locked && <LockKeyhole className="size-2.5 text-primary" aria-label="locked" />}
              </span>
              <span className={cn('font-mono text-[11px] font-semibold tabular-nums', dirTone(d))}>
                {card.lock_state === 'SYNCING' ? '—' : pct(card.locked_signal?.locked_agreement_pct ?? card.closed_agreement_pct)}
              </span>
              <span className="mt-0.5 h-0.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <span
                  className={cn(
                    'block h-full transition-[width] duration-300',
                    card.is_locked ? 'bg-primary' : d === 'LONG' ? 'bg-positive/75' : d === 'SHORT' ? 'bg-negative/75' : 'bg-muted-foreground/40',
                  )}
                  style={{ width: `${card.is_locked ? 100 : gateRatio}%` }}
                />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

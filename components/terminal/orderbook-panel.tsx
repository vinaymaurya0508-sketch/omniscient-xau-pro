'use client'

import { BookOpen, Flame, Zap } from 'lucide-react'
import type { EngineSnapshot } from '@/lib/xau/engine'
import { num, pct, px, SYNCING, tone } from '@/lib/xau/format'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

export function OrderBookPanel({ s, compact }: { s: EngineSnapshot; compact?: boolean }) {
  const book = s.book
  const ts = s.tapeStats
  const levels = compact ? 5 : 8

  const asks = book ? book.asks.slice(0, levels).reverse() : []
  const bids = book ? book.bids.slice(0, levels) : []
  const maxCum = book
    ? Math.max(
        asks[0]?.cumQty ?? 0,
        bids[bids.length - 1]?.cumQty ?? 0,
        0.001,
      )
    : 1

  const whaleNet = ts.whaleBuyVol - ts.whaleSellVol

  return (
    <Panel
      title="L2 order book · flow velocity"
      icon={<BookOpen className="size-3.5" />}
      action={
        <span className="font-mono text-[9px] font-normal text-muted-foreground">
          {book ? `${book.spread.toFixed(1)} (${book.spreadBps.toFixed(2)} bps)` : SYNCING}
        </span>
      }
    >
      {/* Depth Imbalance Meter */}
      <div className="border-b border-border px-3.5 py-2">
        <div className="mb-1 flex items-center justify-between font-mono text-[9px]">
          <span className="text-positive">BID {book ? pct(book.imbalancePct) : '—'} · {book ? num(book.bidTotal, 1) : '—'} XAU</span>
          <span className="text-negative">{book ? num(book.askTotal, 1) : '—'} XAU · ASK {book ? pct(100 - book.imbalancePct) : '—'}</span>
        </div>
        <div className="flex h-1.5 overflow-hidden rounded-full bg-negative/35" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={book?.imbalancePct ?? 50} aria-label="L2 bid-ask liquidity imbalance">
          <div className="h-full bg-positive transition-[width] duration-200" style={{ width: `${book?.imbalancePct ?? 50}%` }} />
        </div>
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[1fr_72px_72px_36px] border-b border-border/60 px-3.5 py-1.5 font-mono text-[9px] text-muted-foreground">
        <span>Price</span>
        <span className="text-right">Size XAU</span>
        <span className="text-right">Cum XAU</span>
        <span className="text-right">Ord</span>
      </div>

      {!book ? (
        <div className="flex flex-1 items-center justify-center py-10 font-mono text-[10px] text-muted-foreground">
          {SYNCING} L2 depth stream...
        </div>
      ) : (
        <div className="flex flex-col font-mono text-[10px] tabular-nums">
          {/* Asks */}
          <div className="flex flex-col">
            {asks.map(lvl => {
              const barPct = Math.min(100, (lvl.cumQty / maxCum) * 100)
              return (
                <div key={`a-${lvl.px}`} className="relative grid grid-cols-[1fr_72px_72px_36px] items-center px-3.5 py-1">
                  <div
                    className="pointer-events-none absolute inset-y-0 right-0 bg-negative/12 transition-[width] duration-150"
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="relative flex items-center gap-1.5 font-medium text-negative">
                    {px(lvl.px, 1)}
                    {lvl.isWall && <span className="rounded bg-negative/20 px-1 text-[8px] font-semibold text-negative">WALL</span>}
                  </span>
                  <span className={cn('relative text-right', lvl.isWall ? 'font-semibold text-foreground' : 'text-foreground/85')}>
                    {num(lvl.qty, 2)}
                  </span>
                  <span className="relative text-right text-muted-foreground">{num(lvl.cumQty, 1)}</span>
                  <span className="relative text-right text-muted-foreground/80">{lvl.orders}</span>
                </div>
              )
            })}
          </div>

          {/* Mid / Spread Ribbon */}
          <div className="flex items-center justify-between border-y border-border bg-secondary/45 px-3.5 py-1.5">
            <span className="font-mono text-xs font-semibold text-foreground">{px(book.midPx, 2)}</span>
            <span className="text-[9px] text-muted-foreground">
              SPREAD <b className="font-mono text-primary">${book.spread.toFixed(2)}</b>
            </span>
          </div>

          {/* Bids */}
          <div className="flex flex-col">
            {bids.map(lvl => {
              const barPct = Math.min(100, (lvl.cumQty / maxCum) * 100)
              return (
                <div key={`b-${lvl.px}`} className="relative grid grid-cols-[1fr_72px_72px_36px] items-center px-3.5 py-1">
                  <div
                    className="pointer-events-none absolute inset-y-0 right-0 bg-positive/12 transition-[width] duration-150"
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="relative flex items-center gap-1.5 font-medium text-positive">
                    {px(lvl.px, 1)}
                    {lvl.isWall && <span className="rounded bg-positive/20 px-1 text-[8px] font-semibold text-positive">WALL</span>}
                  </span>
                  <span className={cn('relative text-right', lvl.isWall ? 'font-semibold text-foreground' : 'text-foreground/85')}>
                    {num(lvl.qty, 2)}
                  </span>
                  <span className="relative text-right text-muted-foreground">{num(lvl.cumQty, 1)}</span>
                  <span className="relative text-right text-muted-foreground/80">{lvl.orders}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 60-Second Order-Flow Velocity & Whale Aggression Footer */}
      <div className="mt-auto border-t border-border bg-secondary/20 px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[9px]">
          <span className="flex items-center gap-1 font-medium text-muted-foreground">
            <Zap className="size-3 text-primary" aria-hidden="true" />
            60S TAKER VELOCITY · <b className="font-mono text-foreground">{ts.tradesPerSec.toFixed(1)}/s</b>
          </span>
          <span className={cn('font-mono font-semibold', tone(ts.netDelta60s))}>
            Δ {num(ts.netDelta60s, 2, true)} XAU
          </span>
        </div>
        <div className="mb-2 flex h-1.5 overflow-hidden rounded-full bg-negative/35">
          <div className="h-full bg-positive transition-[width] duration-300" style={{ width: `${ts.buyPct60s}%` }} />
        </div>
        <div className="flex items-center justify-between font-mono text-[9px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Flame className="size-3 text-primary" aria-hidden="true" />
            Whales (≥2 XAU): <b className="text-foreground">{ts.whaleCount}</b>
          </span>
          <span className={cn('font-semibold', tone(whaleNet))}>
            Whale Δ {num(whaleNet, 2, true)} XAU
          </span>
        </div>
      </div>
    </Panel>
  )
}

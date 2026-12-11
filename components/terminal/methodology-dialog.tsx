'use client'

import { BookOpen, Keyboard, Layers, LockKeyhole, Radio, ScanLine, ShieldCheck, Waves } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

const sections = [
  {
    icon: Radio,
    title: '01 · Zero-timeout multi-host OKX V5 transport',
    body: 'REST hydration routes through an allowlisted same-origin multi-host proxy (app.okx.com → www.okx.com → my.okx.com) with automatic timeout retry and direct fallback, eliminating ISP blocks and signal-timed-out errors. Live streams connect directly over OKX port 443 WebSockets (/ws/v5/business + /ws/v5/public) and automatically fail over to the server-side SSE relay (/api/okx/stream) if direct WebSockets are blocked on your network. Per-socket heartbeats start immediately at Step 0, and buffered boot frames never trigger false latency disconnects.',
  },
  {
    icon: Waves,
    title: '02 · Solution A tick-exact order flow',
    body: 'Mechanism 1 estimates every historical 1m bar with a 70% close-location / 30% body hybrid (tick rule on flat bars). Mechanism 4 overlays today’s tick-exact 1m flow from the okx_xau_flow_YYYY_MM_DD ring-buffer. Mechanism 3 replaces fully covered 1m bars with ~1,000 real taker prints from /market/trades + /market/history-trades. Mechanism 2 rolls those 1m deltas into every 3m–4H bar of the last 25 hours so absorption wicks preserve their true net delta.',
  },
  {
    icon: BookOpen,
    title: '03 · Live L2 DOM order book, whale scanner & gold killzones',
    body: 'Real-time books5 streams top-of-book depth, spread in basis points, cumulative XAU depth, liquidity walls (≥2.15× average top-level size), and live bid/ask imbalance. The tape tracks 60-second order-flow velocity (trades/sec, net delta, and ≥2 XAU whale sweeps). Gold session ranges (Asian 00–08, London 08–16, NY 13–21 UTC) and London Open / NY Overlap PM Fix killzones track session highs, lows, and sweeps alongside OKX’s live XAU Account Long/Short ratio.',
  },
  {
    icon: Layers,
    title: '04 · Close-confirmed Signal Agreement & close-candle intelligence',
    body: 'Each timeframe scores LONG and SHORT out of 100 on 8 order-flow factors. Agreement = 45% intra-TF score on the CLOSED candle + 25% non-repainting close-candle anatomy (CLV, body %, pattern, delta confirmation, 20-bar volume ratio, EMA side) + 30% weighted cross-TF alignment (higher timeframes weigh up to 2×). The live forming-bar score is displayed separately and never triggers a lock.',
  },
  {
    icon: ScanLine,
    title: '05 · FVG candle-fill logic & ideal limit entry',
    body: 'Fair-value gaps (3-candle imbalances) are tracked across the last 80 closed bars with live fill percentages until mitigated. Ideal entry targets the nearest unfilled FVG edge, else the signal candle 50% equilibrium, else 33% of stop distance — constrained to 15–60% of the way toward the structural stop.',
  },
  {
    icon: LockKeyhole,
    title: '06 · Immutable 64-bit FNV-1a sealed lock & risk sizer',
    body: 'Exactly one lock decision per confirmed close when all 8 gates pass. Entry, ideal entry, structural stop and TP1–TP3 are deep-frozen and sealed with a 64-bit FNV-1a fingerprint re-verified every tick and across reloads. TP1 trails SL to breakeven; TP2 trails to TP1. The built-in position sizer computes exact XAU size, OKX SWAP contracts (qty / ctVal), margin, estimated liquidation price, OKX maker/taker fees, and 40/35/25 scale-out PnL.',
  },
]

const shortcuts = [
  { key: '1 – 8', desc: 'Switch active timeframe (1m → 4H)' },
  { key: 'F', desc: 'Toggle fullscreen candlestick chart' },
  { key: 'Esc', desc: 'Exit fullscreen chart' },
  { key: 'M', desc: 'Mute / unmute live Web Audio alert chimes' },
  { key: '?', desc: 'Open methodology & keyboard shortcuts' },
]

export function MethodologyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86svh] overflow-y-auto border border-border bg-card p-6 sm:max-w-2xl">
        <DialogHeader>
          <span className="eyebrow">OMNISCIENT v19 PRO · TRANSPARENT BY DESIGN</span>
          <DialogTitle className="mt-1.5 text-xl">Pure OKX V5 XAU-USDT-SWAP Order Flow.</DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-relaxed">
            Every quote, order-book level, delta bar, session range, and close-candle signal comes exclusively from live public OKX V5 market data. Zero API keys, zero synthetic values.
          </DialogDescription>
        </DialogHeader>

        <Alert className="my-1 border-primary/25 bg-primary/5 p-3">
          <ShieldCheck className="text-primary" />
          <AlertTitle className="text-xs text-primary">Agreement is not probability</AlertTitle>
          <AlertDescription className="mt-1 text-xs leading-relaxed">
            Signal Agreement measures how many rule-based order-flow factors align on a confirmed close. It is not a win-rate guarantee and does not place live exchange orders.
          </AlertDescription>
        </Alert>

        <div className="flex flex-col gap-4 text-xs leading-relaxed text-muted-foreground">
          {sections.map(s => (
            <section key={s.title}>
              <h3 className="mb-1.5 flex items-center gap-2 font-medium text-foreground">
                <s.icon className="size-4 text-primary" />
                {s.title}
              </h3>
              <p>{s.body}</p>
            </section>
          ))}
        </div>

        <div className="mt-2 rounded-md border border-border bg-secondary/20 p-3.5">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-foreground">
            <Keyboard className="size-4 text-primary" />
            Desk Keyboard Shortcuts
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {shortcuts.map(sc => (
              <div key={sc.key} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">{sc.desc}</span>
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-primary">
                  {sc.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

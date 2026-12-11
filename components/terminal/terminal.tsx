'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  ChevronRight,
  CircleHelp,
  Crosshair,
  Gauge,
  Gem,
  LayoutDashboard,
  LockKeyhole,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  TriangleAlert,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useXauEngine } from '@/hooks/use-xau-engine'
import { TFS, TF_LABEL, TF_MS, type Tf } from '@/lib/xau/constants'
import { emptyConfluence } from '@/lib/xau/confluence'
import { emptyCard, type Consensus } from '@/lib/xau/scalp-cards'
import { emptySessionIntel } from '@/lib/xau/sessions'
import { num, px, SYNCING, utcTime } from '@/lib/xau/format'
import { cn } from '@/lib/utils'
import { StatusDot } from './panel'
import { ScalpCardView } from './scalp-card'
import { ConsensusBar } from './consensus-bar'
import { LiquidityPanel, MatrixPanel, VwapPanel } from './flow-panels'
import { DiagnosticsPanel, HistoryPanel, TapePanel, TelemetryPanel } from './telemetry-panels'
import { MethodologyDialog } from './methodology-dialog'
import { CandleFillPanel, CloseIntelPanel } from './candle-intel-panel'
import { OrderBookPanel } from './orderbook-panel'
import { RiskCalculatorPanel } from './risk-calculator'
import { SessionSentimentPanel } from './session-panel'
import { AlertFeedStrip } from './alert-feed'

const PriceChart = dynamic(() => import('./price-chart').then(m => m.PriceChart), {
  ssr: false,
  loading: () => (
    <div className="terminal-panel chart-panel">
      <div className="panel-heading">PRICE ACTION · SOLUTION-A ORDER FLOW</div>
      <div className="flex flex-1 items-center justify-center font-mono text-xs text-muted-foreground">
        Loading chart engine…
      </div>
    </div>
  ),
})

type View = 'terminal' | 'cards' | 'intel' | 'flow' | 'diagnostics'
type RailTab = 'signal' | 'dom' | 'risk'

const views = [
  { id: 'terminal', label: 'Desk', icon: LayoutDashboard },
  { id: 'cards', label: '8-TF Matrix', icon: Crosshair },
  { id: 'intel', label: 'Close Intel', icon: ScanLine },
  { id: 'flow', label: 'Order Flow & DOM', icon: Waves },
  { id: 'diagnostics', label: 'Watchdog', icon: Gauge },
] as const

const EMPTY_CARDS = Object.fromEntries(TFS.map(tf => [tf, emptyCard(tf)])) as Record<Tf, ReturnType<typeof emptyCard>>
const EMPTY_CONSENSUS: Consensus = {
  global_aligned_count: 0,
  global_dir: 'SYNCING',
  global_signal_agreement_pct: 0,
  bull_tfs: 0,
  bear_tfs: 0,
  ready_tfs: 0,
  locked_count: 0,
  hottest_tf: null,
}
const EMPTY_CONFLUENCE = emptyConfluence()
const EMPTY_SESSIONS = emptySessionIntel()

export function Terminal() {
  const [tf, setTf] = useState<Tf>('5m')
  const [view, setView] = useState<View>('terminal')
  const [railTab, setRailTab] = useState<RailTab>('signal')
  const [chartExpanded, setChartExpanded] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [methodology, setMethodology] = useState(false)

  const { snapshot: s, forceResync, setTransportPreference } = useXauEngine(soundEnabled)

  // Desk hotkeys: 1-8 timeframes, F fullscreen chart, Esc exit, M mute/unmute, ? methodology
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key >= '1' && e.key <= '8') {
        const nextTf = TFS[Number(e.key) - 1]
        if (nextTf) setTf(nextTf)
      } else if (e.key === 'f' || e.key === 'F') {
        setChartExpanded(v => !v)
      } else if (e.key === 'Escape' && chartExpanded) {
        setChartExpanded(false)
      } else if (e.key === 'm' || e.key === 'M') {
        setSoundEnabled(v => !v)
      } else if (e.key === '?') {
        setMethodology(v => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [chartExpanded])

  const cards = s?.cards ?? EMPTY_CARDS
  const consensus = s?.consensus ?? EMPTY_CONSENSUS
  const confluence = s?.confluence ?? EMPTY_CONFLUENCE
  const sessions = s?.sessions ?? EMPTY_SESSIONS
  const now = s?.nowSyncedMs ?? 0
  const feed = s?.feedStatus ?? 'SYNCING'
  const live = feed === 'LIVE'
  const price = s?.lastPrice ?? 0
  const prevPrice = s?.prevPrice ?? 0
  const tickDir = price > 0 && prevPrice > 0 && price !== prevPrice ? (price > prevPrice ? 'up' : 'down') : null
  const sod = s?.index?.sodUtc0 ?? s?.ticker?.open24h ?? 0
  const change = price > 0 && sod > 0 ? (price / sod - 1) * 100 : null
  const positive = change !== null && change >= 0
  const focus = cards[tf]

  const left = now ? Math.floor((TF_MS[tf] - (now % TF_MS[tf])) / 1000) : null
  const countdown =
    left === null
      ? '—'
      : left >= 3600
        ? `${Math.floor(left / 3600)}h ${String(Math.floor((left % 3600) / 60)).padStart(2, '0')}m`
        : `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`

  const pubTransport = s?.telemetry.sockets.public.transport
  const transportBadge =
    pubTransport === 'sse-relay' ? 'SSE RELAY' : pubTransport === 'ws-8443' ? 'WS 8443' : 'WS 443'
  const rttMs = s?.telemetry.exchange_latency_ms ?? s?.telemetry.rest.lastRttMs ?? null

  const cardGrid = (
    <section aria-label="8-timeframe scalp trade matrix" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {TFS.map(k => (
        <ScalpCardView key={k} card={cards[k]} nowMs={now} active={k === tf} onSelect={() => setTf(k)} />
      ))}
    </section>
  )

  return (
    <div className="terminal-app">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-20 focus:z-50 focus:rounded focus:bg-primary focus:p-3 focus:text-primary-foreground"
      >
        Skip to terminal workspace
      </a>

      <header className="app-header">
        <a href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Omniscient terminal home">
          <span className="brand-mark">
            <Gem className="size-4" strokeWidth={1.6} />
          </span>
          <span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-[0.16em]">
              OMNISCIENT<span className="text-primary">.</span>
              <span className="rounded border border-primary/40 bg-primary/10 px-1 py-px font-mono text-[8px] font-semibold tracking-wider text-primary">
                PRO
              </span>
            </span>
            <span className="mt-0.5 block font-mono text-[8px] tracking-[0.18em] text-muted-foreground">
              XAU-USDT-SWAP · PURE OKX V5
            </span>
          </span>
        </a>

        <span className="ml-4 hidden h-5 border-l border-border xl:block" />
        <div className="ml-4 hidden items-center gap-2 xl:flex">
          <span className="text-[10px] text-muted-foreground">SESSION</span>
          <ChevronRight className="size-3 text-muted-foreground" />
          <span
            className={cn(
              'rounded border px-2 py-0.5 font-mono text-[9px] font-medium',
              sessions.isKillzone
                ? 'border-primary/45 bg-primary/12 text-primary'
                : 'border-border bg-secondary/40 text-foreground/85',
            )}
          >
            {sessions.shortLabel}
            {sessions.isKillzone ? ' · KILLZONE' : ''}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3.5">
          <Badge
            variant="outline"
            className={cn(
              'h-6 gap-1.5 rounded border-border font-mono text-[9px] font-normal',
              live ? 'bg-positive/8 text-positive border-positive/30' : 'bg-primary/8 text-primary border-primary/30',
            )}
          >
            <StatusDot live={live} />
            <span>{feed}</span>
            <span className="hidden text-muted-foreground sm:inline">
              · {transportBadge}
              {rttMs !== null ? ` · ${rttMs}ms` : ''}
            </span>
          </Badge>

          <div className="hidden text-right font-mono md:block">
            <div className="text-[11px] font-medium text-foreground tabular-nums">
              {utcTime(now)} <span className="text-muted-foreground">UTC</span>
            </div>
            <div className="text-[8px] text-muted-foreground">
              OFFSET {s ? `${s.clockOffsetMs >= 0 ? '+' : ''}${s.clockOffsetMs}ms` : SYNCING}
            </div>
          </div>

          <span className="hidden h-5 border-l border-border sm:block" />

          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => setSoundEnabled(v => !v)}
            aria-label={soundEnabled ? 'Mute audio alerts (M)' : 'Enable audio alerts (M)'}
            title={soundEnabled ? 'Audio alerts ON (M)' : 'Audio alerts OFF (M)'}
            className={cn(soundEnabled ? 'text-primary' : 'text-muted-foreground')}
          >
            {soundEnabled ? <Volume2 className="size-4!" /> : <VolumeX className="size-4!" />}
          </Button>

          <Button
            size="icon-sm"
            variant="ghost"
            onClick={forceResync}
            aria-label="Force OKX feed resync"
            title="Force OKX resync"
            className="text-muted-foreground hover:text-primary"
          >
            <RefreshCw className="size-3.5!" />
          </Button>

          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => setMethodology(true)}
            aria-label="Methodology and keyboard shortcuts"
            title="Methodology & shortcuts (?)"
            className="text-muted-foreground hover:text-foreground"
          >
            <CircleHelp className="size-4!" />
          </Button>
        </div>
      </header>

      <div className="app-body">
        <aside className="icon-rail" aria-label="Workspace navigation">
          <div className="flex flex-col gap-2.5">
            {views.map(item => (
              <Button
                key={item.id}
                variant="ghost"
                size="icon"
                onClick={() => setView(item.id)}
                aria-label={item.label}
                title={item.label}
                aria-current={view === item.id ? 'page' : undefined}
                className={cn(
                  'size-9 rounded-md',
                  view === item.id ? 'bg-primary/14 text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <item.icon className="size-4!" />
              </Button>
            ))}
          </div>
        </aside>

        <div className="workspace-shell">
          <nav className="workspace-nav" aria-label="Terminal sections">
            <div className="flex min-w-0 items-stretch gap-5 overflow-x-auto sm:gap-7">
              {views.map(item => (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  aria-current={view === item.id ? 'page' : undefined}
                  className={cn('workspace-tab', view === item.id && 'active')}
                >
                  <item.icon className="size-3" />
                  {item.label}
                  {item.id === 'terminal' && (
                    <span className="ml-1 hidden rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[8px] text-primary sm:inline">
                      LIVE
                    </span>
                  )}
                  {item.id === 'cards' && consensus.locked_count > 0 && (
                    <span className="ml-1 rounded bg-positive/15 px-1.5 py-0.5 font-mono text-[8px] text-positive">
                      {consensus.locked_count}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="ml-auto hidden shrink-0 items-center gap-2 pl-4 text-[9px] text-muted-foreground lg:flex">
              <LockKeyhole className="size-3 text-primary" />
              Immutable Close-Candle Sealed Lock
              <Badge variant="outline" className="ml-1 h-4 rounded border-border px-1.5 font-mono text-[8px] text-primary">
                v19.0
              </Badge>
            </div>
          </nav>

          <main id="workspace" className="workspace-content">
            {/* Instrument Strip / Bullion Market Ribbon */}
            <div className="instrument-strip">
              <div className="flex shrink-0 items-center gap-3">
                <span className="gold-coin">
                  <span className="text-[18px] leading-none font-semibold">Au</span>
                  <span className="mt-0.5 text-[7px] tracking-[0.14em]">GOLD</span>
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base font-semibold tracking-tight">XAUUSDT</h1>
                    <span className="rounded border border-primary/35 bg-primary/10 px-1.5 py-0.5 font-mono text-[8px] text-primary">
                      PERP
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                    OKX · XAU-USDT-SWAP · 0.001 XAU/ct
                  </div>
                </div>
              </div>

              <div className="price-block">
                <div
                  key={`${price}`}
                  className={cn(
                    'font-mono text-[28px] leading-none font-semibold tracking-[-0.04em] tabular-nums',
                    tickDir === 'up' && 'tick-flash-up',
                    tickDir === 'down' && 'tick-flash-down',
                  )}
                >
                  {px(price, 1)}
                </div>
                <div className={cn('mt-1.5 flex items-center gap-1 text-[10px]', positive ? 'text-positive' : 'text-negative')}>
                  {change !== null && (positive ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />)}
                  <span className="font-mono font-medium">
                    {change === null ? SYNCING : `${positive ? '+' : ''}${change.toFixed(2)}%`}
                  </span>
                  <span className="ml-1 text-muted-foreground">vs 00:00 UTC</span>
                </div>
              </div>

              <div className="ticker-stat">
                <span>Bid / Ask</span>
                <b>
                  <span className="text-positive">{px(s?.bbo.bid, 1)}</span> <em>/</em>{' '}
                  <span className="text-negative">{px(s?.bbo.ask, 1)}</span>
                </b>
              </div>

              <div className="ticker-stat hidden lg:flex">
                <span>24h Range</span>
                <div className="flex flex-col gap-1">
                  <b>
                    {px(s?.ticker?.low24h ?? s?.index?.low24h, 1)} <em>–</em> {px(s?.ticker?.high24h ?? s?.index?.high24h, 1)}
                  </b>
                  <div className="h-1 w-28 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-[width] duration-300"
                      style={{ width: `${s?.ticker?.rangePosPct ?? 50}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="ticker-stat">
                <span>Mark / Index</span>
                <b>
                  {px(s?.mark?.markPx, 1)} <em>/</em> {px(s?.index?.idxPx, 1)}
                </b>
              </div>

              <div className="ticker-stat hidden xl:flex">
                <span>Funding</span>
                <b>{s?.funding ? `${(s.funding.fundingRate * 100).toFixed(4)}%` : SYNCING}</b>
              </div>

              <div className="ticker-stat hidden xl:flex">
                <span>
                  OI <small>XAU</small>
                </span>
                <b>{s?.oi ? s.oi.oiCcy.toLocaleString('en-US', { maximumFractionDigits: 0 }) : SYNCING}</b>
              </div>

              <div className="ticker-stat hidden 2xl:flex">
                <span>Crowd L/S</span>
                <b className={s?.longShort ? (s.longShort.ratio >= 1.5 ? 'text-positive' : 'text-foreground') : ''}>
                  {s?.longShort ? `${s.longShort.ratio.toFixed(2)} (${s.longShort.longPct.toFixed(0)}%L)` : SYNCING}
                </b>
              </div>

              <div className="ml-auto shrink-0 text-right">
                <div className="font-mono text-[9px] text-muted-foreground">NEXT {TF_LABEL[tf]} CLOSE</div>
                <div className="mt-1 font-mono text-base font-semibold text-primary tabular-nums">{countdown}</div>
              </div>
            </div>

            {s && (s.error || feed === 'STALE_HALT' || feed === 'RECONNECTING') && (
              <Alert className="mb-4 border-primary/30 bg-primary/8 text-primary">
                <TriangleAlert />
                <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                  <div>
                    <AlertTitle className="text-xs">
                      {feed === 'STALE_HALT'
                        ? 'Feed halted: stale telemetry'
                        : feed === 'RECONNECTING'
                          ? 'Reconnecting OKX stream (auto-failover active)'
                          : 'OKX hydration notice'}
                    </AlertTitle>
                    <AlertDescription className="text-[11px]">
                      {s.error ?? 'Automatic failover and gap healing run in the background; locks unlock once both streams are LIVE.'}
                    </AlertDescription>
                  </div>
                  <Button size="xs" variant="outline" onClick={forceResync} className="border-primary/40 font-mono text-[10px] text-primary">
                    <RefreshCw className="mr-1 size-3" />
                    Retry now
                  </Button>
                </div>
              </Alert>
            )}

            <div className="flex flex-col gap-3.5">
              {s && s.alerts.length > 0 && <AlertFeedStrip alerts={s.alerts} onSelectTf={setTf} />}

              {(view === 'terminal' || view === 'cards') && (
                <ConsensusBar consensus={consensus} cards={cards} active={tf} onSelect={setTf} />
              )}

              {view === 'terminal' && (
                <>
                  <div className="primary-grid">
                    <PriceChart
                      bars={s?.bars[tf] ?? []}
                      tf={tf}
                      onTfChange={setTf}
                      live={live}
                      tick={s?.tickSz ?? 0}
                      nowMs={now}
                      confluence={confluence}
                      sessions={sessions}
                      locked={focus.locked_signal}
                      trailSl={focus.dynamic_trail_sl}
                      preview={focus.preview}
                      fill={focus.fill}
                      expanded={chartExpanded}
                      onToggleExpand={() => setChartExpanded(v => !v)}
                    />

                    {/* Right Institutional Execution Rail */}
                    <div className="flex min-w-0 flex-col gap-2.5">
                      <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-card p-1 font-mono text-[10px]" role="tablist" aria-label="Execution rail mode">
                        {([
                          ['signal', 'Signal', Crosshair],
                          ['dom', 'L2 DOM', BookOpen],
                          ['risk', 'Sizer', Calculator],
                        ] as const).map(([id, label, Icon]) => (
                          <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={railTab === id}
                            onClick={() => setRailTab(id)}
                            className={cn(
                              'flex items-center justify-center gap-1.5 rounded py-1.5 transition-colors',
                              railTab === id ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <Icon className="size-3" aria-hidden="true" />
                            {label}
                          </button>
                        ))}
                      </div>

                      {railTab === 'signal' && (
                        <>
                          <ScalpCardView card={focus} nowMs={now} active large />
                          {focus.locked_signal && (
                            <div className="rounded-md border border-border bg-card p-3">
                              <div className="mb-2 font-mono text-[8px] tracking-wider text-muted-foreground uppercase">
                                LOCKED TF SNAPSHOT (FROZEN AT CLOSE)
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {focus.locked_signal.locked_tf_snapshot.map(row => (
                                  <div key={row.tf} className="rounded border border-border px-1 py-1 text-center font-mono text-[9px]">
                                    <div className="text-muted-foreground">{TF_LABEL[row.tf]}</div>
                                    <div className={row.dir === 'LONG' ? 'text-positive' : row.dir === 'SHORT' ? 'text-negative' : 'text-muted-foreground'}>
                                      {row.dir === 'NEUTRAL' || row.dir === 'SYNCING' ? '—' : row.dir[0]} {row.intra_pct.toFixed(0)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {railTab === 'dom' && s && <OrderBookPanel s={s} compact />}
                      {railTab === 'risk' && <RiskCalculatorPanel card={focus} ctVal={s?.ctVal ?? 0.001} />}
                    </div>
                  </div>

                  {/* 8-Timeframe Scalp Card Matrix */}
                  {cardGrid}

                  {/* Microstructure Triad: Live L2 DOM + Gold Sessions/L-S Ratio + Position Sizer */}
                  {s && (
                    <div className="grid gap-3.5 lg:grid-cols-3">
                      <OrderBookPanel s={s} compact />
                      <SessionSentimentPanel s={s} />
                      <RiskCalculatorPanel card={focus} ctVal={s.ctVal} />
                    </div>
                  )}

                  {/* Close-Candle Intelligence & FVG Fill Deck */}
                  <div className="grid gap-3.5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <CloseIntelPanel cards={cards} active={tf} onSelect={setTf} />
                    <CandleFillPanel card={focus} />
                  </div>

                  {/* Confluence Triad */}
                  <div className="secondary-grid !my-0">
                    <LiquidityPanel c={confluence} />
                    <VwapPanel c={confluence} />
                    <MatrixPanel c={confluence} />
                  </div>

                  {/* Telemetry + Whale Tape */}
                  {s && (
                    <div className="grid gap-3.5 lg:grid-cols-2">
                      <TelemetryPanel s={s} />
                      <TapePanel s={s} />
                    </div>
                  )}

                  {/* Session Analytics & Resolved History */}
                  {s && <HistoryPanel s={s} />}
                </>
              )}

              {view === 'cards' && (
                <>
                  {cardGrid}
                  <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                    <RiskCalculatorPanel card={focus} ctVal={s?.ctVal ?? 0.001} />
                    {s && <HistoryPanel s={s} />}
                  </div>
                </>
              )}

              {view === 'intel' && (
                <>
                  <div className="grid gap-3.5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <CloseIntelPanel cards={cards} active={tf} onSelect={setTf} />
                    <CandleFillPanel card={focus} />
                  </div>
                  <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <ScalpCardView card={focus} nowMs={now} active large />
                    {s && <SessionSentimentPanel s={s} />}
                  </div>
                </>
              )}

              {view === 'flow' && (
                <>
                  {s && (
                    <div className="grid gap-3.5 lg:grid-cols-2">
                      <OrderBookPanel s={s} />
                      <SessionSentimentPanel s={s} />
                    </div>
                  )}
                  <div className="secondary-grid !my-0">
                    <LiquidityPanel c={confluence} />
                    <VwapPanel c={confluence} />
                    <MatrixPanel c={confluence} />
                  </div>
                  {s && (
                    <div className="grid gap-3.5 lg:grid-cols-2">
                      <TelemetryPanel s={s} />
                      <TapePanel s={s} />
                    </div>
                  )}
                </>
              )}

              {view === 'diagnostics' && s && (
                <div className="grid gap-3.5 lg:grid-cols-2">
                  <DiagnosticsPanel s={s} onForceResync={forceResync} onTransportChange={setTransportPreference} />
                  <TelemetryPanel s={s} />
                </div>
              )}
              {!s && view === 'diagnostics' && <p className="font-mono text-xs text-muted-foreground">{SYNCING}</p>}
            </div>

            <div className="workspace-disclaimer">
              <ShieldCheck className="size-3.5 shrink-0 text-primary" />
              <p>
                Signal Agreement is a rule-based order-flow factor count confirmed on candle close, not a probability of profit or a guarantee of accuracy. This terminal does not place trades.
              </p>
              <button onClick={() => setMethodology(true)} className="ml-auto shrink-0 font-mono text-primary hover:underline">
                Methodology & Keys <span aria-hidden="true">↗</span>
              </button>
            </div>
          </main>

          <footer className="status-footer">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <StatusDot live={live} />
                <span className={live ? 'text-positive' : 'text-primary'}>{feed}</span>
              </span>
              <span className="hidden sm:inline">OKX V5 · XAU-USDT-SWAP · {transportBadge}</span>
              <span className="hidden lg:inline">
                REST {s?.telemetry.rest.route.toUpperCase() ?? 'PROXY'} ({s?.telemetry.rest.host ?? 'app.okx.com'})
              </span>
              <span className="hidden xl:inline">
                60s Flow {s ? `${num(s.tapeStats.netDelta60s, 1, true)} XAU · ${s.tapeStats.tradesPerSec.toFixed(1)} tps` : SYNCING}
              </span>
            </div>
            <span className="hidden items-center gap-1.5 sm:flex">
              <ShieldCheck className="size-3" />
              Pure OKX V5 · Zero synthetic data
              <span className="mx-2 text-border">|</span>
              <span className="text-primary">OMNISCIENT v19 PRO</span>
            </span>
          </footer>
        </div>
      </div>

      <MethodologyDialog open={methodology} onOpenChange={setMethodology} />
    </div>
  )
}

'use client'

import { memo, useEffect, useRef, useState } from 'react'
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import { CandlestickChart, Eye, LoaderCircle, Maximize2, Minimize2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Panel, StatusDot } from './panel'
import { TFS, TF_LABEL, TF_MS, VIEWPORT, type Tf } from '@/lib/xau/constants'
import { emaSeries } from '@/lib/xau/indicators'
import { num, px, utcTime } from '@/lib/xau/format'
import type { CandleFill, Confluence, LockedSignal, ScalpCard, SessionIntel, XBar } from '@/lib/xau/types'
import { cn } from '@/lib/utils'

type SubPaneMode = 'delta' | 'volume' | 'cvd'
type OverlayKey = 'ema' | 'vwap' | 'pdh' | 'sessions' | 'fvg' | 'signal'

type Props = {
  bars: XBar[]
  tf: Tf
  onTfChange: (tf: Tf) => void
  live: boolean
  tick: number
  nowMs: number
  confluence: Confluence
  sessions: SessionIntel
  locked: LockedSignal | null
  trailSl: number
  preview?: ScalpCard['preview']
  fill?: CandleFill | null
  expanded: boolean
  onToggleExpand: () => void
}

const t = (ms: number) => (ms / 1000) as UTCTimestamp

const OVERLAY_LABELS: { key: OverlayKey; label: string }[] = [
  { key: 'ema', label: 'EMA' },
  { key: 'vwap', label: 'VWAP' },
  { key: 'pdh', label: 'PDH/L' },
  { key: 'sessions', label: 'SES' },
  { key: 'fvg', label: 'FVG' },
  { key: 'signal', label: 'SIG' },
]

export const PriceChart = memo(function PriceChart({
  bars,
  tf,
  onTfChange,
  live,
  tick,
  nowMs,
  confluence,
  sessions,
  locked,
  trailSl,
  preview,
  fill,
  expanded,
  onToggleExpand,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const candles = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const hist = useRef<ISeriesApi<'Histogram'> | null>(null)
  const cvdLine = useRef<ISeriesApi<'Line'> | null>(null)
  const emas = useRef<ISeriesApi<'Line'>[]>([])
  const barMapRef = useRef<Map<number, XBar>>(new Map())
  const shape = useRef({ tf: '', first: 0, length: 0, subPane: 'delta' as SubPaneMode })

  const [subPane, setSubPane] = useState<SubPaneMode>('delta')
  const [overlays, setOverlays] = useState<Record<OverlayKey, boolean>>({
    ema: true,
    vwap: true,
    pdh: true,
    sessions: false,
    fvg: true,
    signal: true,
  })
  const [hoveredBar, setHoveredBar] = useState<XBar | null>(null)

  const toggleOverlay = (key: OverlayKey) => setOverlays(prev => ({ ...prev, [key]: !prev[key] }))

  const activeBar = hoveredBar ?? bars.at(-1) ?? null
  const forming = bars.at(-1)
  const closePct = forming && nowMs ? Math.max(0, Math.min(100, ((nowMs - forming.ts) / TF_MS[tf]) * 100)) : 0

  useEffect(() => {
    if (!container.current) return
    const api = createChart(container.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0d141f' },
        textColor: '#8a97ad',
        fontFamily: 'var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace',
        fontSize: 10,
        attributionLogo: false,
      },
      grid: { vertLines: { color: '#18223370' }, horzLines: { color: '#18223370' } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#e2be7270', labelBackgroundColor: '#1c283b' },
        horzLine: { color: '#e2be7270', labelBackgroundColor: '#1c283b' },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.07, bottom: 0.27 }, minimumWidth: 78 },
      timeScale: { borderColor: '#1e2a3b', timeVisible: true, secondsVisible: false, rightOffset: 7 },
    })

    chart.current = api
    candles.current = api.addSeries(CandlestickSeries, {
      upColor: '#2fd4a7',
      downColor: '#f26d7d',
      borderVisible: false,
      wickUpColor: '#2fd4a7',
      wickDownColor: '#f26d7d',
      priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
    })

    hist.current = api.addSeries(HistogramSeries, {
      priceScaleId: 'subpane',
      lastValueVisible: false,
      priceLineVisible: false,
      priceFormat: { type: 'volume' },
    })
    hist.current.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 }, borderVisible: false })

    cvdLine.current = api.addSeries(LineSeries, {
      priceScaleId: 'cvdpane',
      color: '#e2be72',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      visible: false,
    })
    cvdLine.current.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0.02 }, borderVisible: false })

    emas.current = ['#f5d796', '#e2be72', '#8c9cc9'].map(color =>
      api.addSeries(LineSeries, {
        color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      }),
    )

    api.subscribeCrosshairMove(param => {
      if (!param.time || typeof param.time !== 'number') {
        setHoveredBar(null)
        return
      }
      const match = barMapRef.current.get(param.time * 1000) ?? null
      setHoveredBar(match)
    })

    return () => {
      api.remove()
      chart.current = null
      candles.current = null
      hist.current = null
      cvdLine.current = null
      emas.current = []
      shape.current = { tf: '', first: 0, length: 0, subPane: 'delta' }
    }
  }, [])

  useEffect(() => {
    if (tick > 0) {
      candles.current?.applyOptions({
        priceFormat: { type: 'price', precision: Math.max(0, -Math.floor(Math.log10(tick))), minMove: tick },
      })
    }
  }, [tick])

  useEffect(() => {
    emas.current.forEach(series => series.applyOptions({ visible: overlays.ema }))
  }, [overlays.ema])

  useEffect(() => {
    hist.current?.applyOptions({ visible: subPane !== 'cvd' })
    cvdLine.current?.applyOptions({ visible: subPane === 'cvd' })
  }, [subPane])

  useEffect(() => {
    const series = candles.current
    if (!series || !bars.length) return

    const map = new Map<number, XBar>()
    for (const b of bars) map.set(b.ts, b)
    barMapRef.current = map

    const tail = bars[bars.length - 1]
    const s = shape.current
    const incremental =
      s.tf === tf &&
      s.subPane === subPane &&
      s.first === bars[0].ts &&
      (s.length === bars.length || s.length + 1 === bars.length)

    const toCandle = (b: XBar) => ({ time: t(b.ts), open: b.open, high: b.high, low: b.low, close: b.close })
    const toHist = (b: XBar) =>
      subPane === 'volume'
        ? { time: t(b.ts), value: b.volume, color: b.close >= b.open ? '#2fd4a755' : '#f26d7d55' }
        : { time: t(b.ts), value: Math.abs(b.delta), color: b.delta >= 0 ? '#2fd4a775' : '#f26d7d75' }

    if (incremental && subPane !== 'cvd') {
      if (s.length + 1 === bars.length && bars.length > 1) {
        series.update(toCandle(bars[bars.length - 2]))
        hist.current?.update(toHist(bars[bars.length - 2]))
      }
      series.update(toCandle(tail))
      hist.current?.update(toHist(tail))
    } else {
      series.setData(bars.map(toCandle))
      if (subPane === 'cvd') {
        let running = 0
        cvdLine.current?.setData(
          bars.map(b => {
            running += b.delta
            return { time: t(b.ts), value: Math.round(running * 100) / 100 }
          }),
        )
      } else {
        hist.current?.setData(bars.map(toHist))
      }
    }

    const closes = bars.map(b => b.close)
    ;[9, 20, 50].forEach((period, i) => {
      const values = emaSeries(closes, period)
      emas.current[i]?.setData(values.map((value, j) => ({ time: t(bars[j].ts), value })).slice(period))
    })

    if (s.tf !== tf) {
      chart.current?.timeScale().setVisibleLogicalRange({ from: Math.max(0, bars.length - VIEWPORT[tf]), to: bars.length + 5 })
    }
    shape.current = { tf, first: bars[0].ts, length: bars.length, subPane }
  }, [bars, tf, subPane])

  const levelKey = [
    overlays.vwap,
    overlays.pdh,
    overlays.sessions,
    overlays.fvg,
    overlays.signal,
    confluence.pdh,
    confluence.pdl,
    sessions.asian.high,
    sessions.asian.low,
    sessions.london.high,
    sessions.london.low,
    confluence.utc_vwap?.toFixed(1),
    confluence.vwap_upper_1sd?.toFixed(1),
    confluence.vwap_lower_1sd?.toFixed(1),
    confluence.vwap_upper_2sd?.toFixed(1),
    confluence.vwap_lower_2sd?.toFixed(1),
    locked?.signal_id,
    trailSl,
    locked ? '' : preview?.ideal.toFixed(1),
    fill?.nearest_bull?.id,
    fill?.nearest_bull?.top,
    fill?.nearest_bear?.id,
    fill?.nearest_bear?.bottom,
  ].join('|')

  useEffect(() => {
    const series = candles.current
    if (!series) return
    const lines: IPriceLine[] = []
    const add = (
      price: number | null | undefined,
      color: string,
      title: string,
      style = LineStyle.Dashed,
      lineWidth: 1 | 2 = 1,
      axisLabelVisible = true,
    ) => {
      if (price && price > 0) {
        lines.push(series.createPriceLine({ price, color, title, lineWidth, lineStyle: style, axisLabelVisible }))
      }
    }

    if (overlays.pdh) {
      add(confluence.pdh, '#c4a7f5', 'PDH', LineStyle.Solid)
      add(confluence.pdl, '#c4a7f5', 'PDL', LineStyle.Solid)
    }

    if (overlays.sessions) {
      add(sessions.asian.high, '#e2be7278', 'ASIA H', LineStyle.SparseDotted)
      add(sessions.asian.low, '#e2be7278', 'ASIA L', LineStyle.SparseDotted)
      add(sessions.london.high, '#7eb8f678', 'LDN H', LineStyle.SparseDotted)
      add(sessions.london.low, '#7eb8f678', 'LDN L', LineStyle.SparseDotted)
    }

    if (overlays.vwap) {
      add(confluence.utc_vwap, '#7eb8f6', 'VWAP', LineStyle.Solid)
      add(confluence.vwap_upper_1sd, '#7eb8f665', '+1SD', LineStyle.Dotted, 1, false)
      add(confluence.vwap_lower_1sd, '#7eb8f665', '-1SD', LineStyle.Dotted, 1, false)
      add(confluence.vwap_upper_2sd, '#7eb8f642', '+2SD', LineStyle.Dotted, 1, false)
      add(confluence.vwap_lower_2sd, '#7eb8f642', '-2SD', LineStyle.Dotted, 1, false)
    }

    if (overlays.signal) {
      if (locked) {
        add(locked.entry_price, '#e2be72', 'ENTRY', LineStyle.Dashed, 2)
        add(locked.ideal_entry, '#e2be72b8', 'IDEAL', LineStyle.Dotted)
        add(locked.initial_sl, '#f26d7d', 'SL', LineStyle.Dashed, 2)
        if (trailSl !== locked.initial_sl) add(trailSl, '#f26d7da8', 'TRAIL', LineStyle.Solid)
        add(locked.tp1_price, '#2fd4a7', 'TP1')
        add(locked.tp2_price, '#2fd4a7', 'TP2')
        add(locked.tp3_price, '#2fd4a7', 'TP3')
      } else if (preview) {
        add(preview.ideal, '#e2be7270', 'IDEAL?', LineStyle.Dotted)
      }
    }

    if (overlays.fvg) {
      if (fill?.nearest_bull) {
        add(fill.nearest_bull.top, '#2fd4a785', 'FVG+', LineStyle.SparseDotted)
        add(fill.nearest_bull.bottom, '#2fd4a750', '', LineStyle.SparseDotted)
      }
      if (fill?.nearest_bear) {
        add(fill.nearest_bear.bottom, '#f26d7d85', 'FVG−', LineStyle.SparseDotted)
        add(fill.nearest_bear.top, '#f26d7d50', '', LineStyle.SparseDotted)
      }
    }

    return () => {
      if (candles.current === series) lines.forEach(line => series.removePriceLine(line))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelKey])

  return (
    <Panel
      title="Price action · Solution-A order flow"
      icon={<CandlestickChart className="size-3.5" />}
      className={cn('chart-panel', expanded && 'chart-expanded')}
      action={
        <div className="flex items-center gap-2 text-[10px] font-normal normal-case tracking-normal">
          <StatusDot live={live} />
          <span className="hidden text-muted-foreground sm:inline">XAU-USDT-SWAP</span>
          <Button size="icon-xs" variant="ghost" onClick={onToggleExpand} aria-label={expanded ? 'Collapse chart (Esc)' : 'Expand chart (F)'} title={expanded ? 'Collapse (Esc)' : 'Fullscreen (F)'}>
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </div>
      }
    >
      <div className="chart-toolbar">
        <div className="flex items-center gap-0.5 overflow-x-auto" role="group" aria-label="Chart timeframe">
          {TFS.map((k, idx) => (
            <Button
              key={k}
              size="xs"
              variant="ghost"
              aria-pressed={tf === k}
              onClick={() => onTfChange(k)}
              title={`Switch to ${TF_LABEL[k]} (hotkey ${idx + 1})`}
              className={cn(
                'h-6 rounded px-2 font-mono text-[11px]',
                tf === k ? 'bg-primary/15 text-primary hover:bg-primary/22' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {TF_LABEL[k]}
            </Button>
          ))}
        </div>

        <span className="mx-1 hidden h-4 border-l border-border md:block" />

        <div className="hidden items-center gap-1 md:flex" role="group" aria-label="Chart overlays">
          <Eye className="mr-0.5 size-3 text-muted-foreground" aria-hidden="true" />
          {OVERLAY_LABELS.map(ov => (
            <button
              key={ov.key}
              type="button"
              onClick={() => toggleOverlay(ov.key)}
              aria-pressed={overlays[ov.key]}
              className={cn(
                'rounded border px-1.5 py-0.5 font-mono text-[9px] transition-colors',
                overlays[ov.key]
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border/70 text-muted-foreground/70 hover:text-foreground',
              )}
            >
              {ov.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <div className="flex rounded border border-border bg-background p-0.5 font-mono text-[9px]" role="group" aria-label="Sub-pane mode">
            {([
              ['delta', 'Δ'],
              ['cvd', 'CVD'],
              ['volume', 'VOL'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSubPane(mode)}
                aria-pressed={subPane === mode}
                className={cn(
                  'rounded px-1.5 py-0.5 transition-colors',
                  subPane === mode ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Reset chart zoom"
            title="Reset zoom"
            onClick={() => chart.current?.timeScale().setVisibleLogicalRange({ from: Math.max(0, bars.length - VIEWPORT[tf]), to: bars.length + 5 })}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>

      {/* Live / Hovered OHLCV + Order-Flow Delta Header */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/60 bg-card/80 px-3.5 py-2 font-mono text-[10px] tabular-nums">
        <span className="font-semibold text-foreground">
          XAUUSDT{' '}
          <span className="font-normal text-muted-foreground">
            · {TF_LABEL[tf]} · {hoveredBar ? `${utcTime(hoveredBar.ts, false)} UTC` : `${bars.length} bars`}
          </span>
        </span>
        {(['open', 'high', 'low', 'close'] as const).map(k => (
          <span key={k} className="text-muted-foreground">
            {k[0].toUpperCase()}{' '}
            <span className={activeBar && activeBar.close >= activeBar.open ? 'text-positive' : 'text-negative'}>
              {px(activeBar?.[k])}
            </span>
          </span>
        ))}
        <span className="text-muted-foreground">
          Vol <span className="text-foreground">{activeBar ? num(activeBar.volume, 1) : '—'}</span>
        </span>
        <span className="text-muted-foreground">
          Buy <span className="text-positive">{activeBar ? num(activeBar.buy_vol, 1) : '—'}</span>
        </span>
        <span className="text-muted-foreground">
          Sell <span className="text-negative">{activeBar ? num(activeBar.sell_vol, 1) : '—'}</span>
        </span>
        <span className="text-muted-foreground">
          Δ{' '}
          <span className={activeBar && activeBar.delta >= 0 ? 'text-positive font-semibold' : 'text-negative font-semibold'}>
            {activeBar ? num(activeBar.delta, 2, true) : '—'}
          </span>{' '}
          XAU
        </span>
      </div>

      {/* Bar close progress hairline */}
      <div className="h-[2px] w-full bg-muted/40" aria-hidden="true">
        <div className="h-full bg-primary/70 transition-[width] duration-500" style={{ width: `${closePct}%` }} />
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={container}
          className="absolute inset-0"
          role="img"
          aria-label={`Live OKX XAUUSDT ${TF_LABEL[tf]} candlestick chart with order-flow delta, EMA 9/20/50, VWAP bands, session levels, and FVG zones`}
        />
        {!bars.length && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card">
            <LoaderCircle className="size-5 animate-spin text-primary" />
            <span className="font-mono text-xs text-muted-foreground">
              SYNCING... hydrating {TF_LABEL[tf]} candles from OKX V5
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-3.5 py-2 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="h-px w-3 bg-[#f5d796]" />EMA 9</span>
        <span className="flex items-center gap-1.5"><i className="h-px w-3 bg-primary" />EMA 20</span>
        <span className="flex items-center gap-1.5"><i className="h-px w-3 bg-chart-3" />EMA 50</span>
        <span className="flex items-center gap-1.5"><i className="h-px w-3 bg-[#7eb8f6]" />00:00 UTC VWAP ±1/2SD</span>
        <span className="flex items-center gap-1.5"><i className="h-px w-3 bg-[#c4a7f5]" />PDH / PDL</span>
        <span className="flex items-center gap-1.5"><i className="h-px w-3 border-t border-dotted border-positive" />Open FVG</span>
        <span className="ml-auto hidden font-mono text-[9px] text-muted-foreground/80 lg:inline">
          Sub-pane: {subPane === 'delta' ? '|Δ| buy − sell' : subPane === 'cvd' ? 'Cumulative Δ (window)' : 'XAU Volume'} · Keys 1–8 TF · F Fullscreen
        </span>
      </div>
    </Panel>
  )
})

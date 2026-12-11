'use client'

import { useState } from 'react'
import { Calculator, Check, Copy, Scale } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TF_LABEL } from '@/lib/xau/constants'
import { num, px } from '@/lib/xau/format'
import type { ScalpCard } from '@/lib/xau/types'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

const RISK_PRESETS = [0.25, 0.5, 1, 2] as const
const LEV_PRESETS = [5, 10, 20, 50, 100] as const

export function RiskCalculatorPanel({ card, ctVal }: { card: ScalpCard; ctVal: number }) {
  const [equity, setEquity] = useState(10000)
  const [riskPct, setRiskPct] = useState(1)
  const [leverage, setLeverage] = useState(20)
  const [entryMode, setEntryMode] = useState<'market' | 'ideal'>('ideal')
  const [copied, setCopied] = useState(false)

  const sig = card.locked_signal
  const pv = card.preview
  const dir = sig?.direction ?? (card.closed_dir === 'LONG' || card.closed_dir === 'SHORT' ? card.closed_dir : null)
  const rawEntry = sig ? (entryMode === 'ideal' ? sig.ideal_entry : sig.entry_price) : pv ? (entryMode === 'ideal' ? pv.ideal : pv.entry) : 0
  const sl = sig ? sig.initial_sl : pv?.sl ?? 0
  const tp1 = sig ? sig.tp1_price : pv?.tp1 ?? 0
  const tp2 = sig ? sig.tp2_price : pv?.tp2 ?? 0
  const tp3 = sig ? sig.tp3_price : pv?.tp3 ?? 0

  const unitContract = ctVal > 0 ? ctVal : 0.001
  const riskUsd = Math.max(0, equity * (riskPct / 100))
  const stopDist = rawEntry > 0 && sl > 0 ? Math.abs(rawEntry - sl) : 0
  const feeRate = entryMode === 'ideal' ? 0.0002 + 0.0005 : 0.0005 + 0.0005 // maker+taker or taker+taker
  const effectiveStopPerXau = stopDist + rawEntry * feeRate
  const qtyXau = effectiveStopPerXau > 0 ? riskUsd / effectiveStopPerXau : 0
  const contracts = Math.floor(qtyXau / unitContract)
  const actualXau = contracts * unitContract
  const notionalUsd = actualXau * rawEntry
  const marginUsd = leverage > 0 ? notionalUsd / leverage : 0
  const actualRiskUsd = actualXau * effectiveStopPerXau
  const marginPctOfEq = equity > 0 ? (marginUsd / equity) * 100 : 0

  const pnlAt = (target: number) => {
    if (!dir || !target || !rawEntry) return 0
    const gross = (dir === 'LONG' ? target - rawEntry : rawEntry - target) * actualXau
    return gross - notionalUsd * feeRate
  }

  const tp1Usd = pnlAt(tp1)
  const tp2Usd = pnlAt(tp2)
  const tp3Usd = pnlAt(tp3)
  const blendedUsd = tp1Usd * 0.4 + tp2Usd * 0.35 + tp3Usd * 0.25
  const estLiq =
    dir && rawEntry > 0 && leverage > 0
      ? dir === 'LONG'
        ? rawEntry * (1 - 1 / leverage + 0.005)
        : rawEntry * (1 + 1 / leverage - 0.005)
      : 0

  const handleCopy = () => {
    if (!dir || !rawEntry) return
    const text = [
      `OMNISCIENT XAU-USDT-SWAP · ${TF_LABEL[card.tf]} ${sig ? 'SEALED LOCK' : 'PREVIEW'}`,
      `Direction: ${dir} (${entryMode === 'ideal' ? 'Ideal Limit' : 'Market Close'})`,
      `Entry: ${rawEntry.toFixed(2)} | SL: ${sl.toFixed(2)}`,
      `TP1: ${tp1.toFixed(2)} | TP2: ${tp2.toFixed(2)} | TP3: ${tp3.toFixed(2)}`,
      `Size: ${actualXau.toFixed(3)} XAU (${contracts} OKX contracts @ ${leverage}x)`,
      `Risk: $${actualRiskUsd.toFixed(2)} (${riskPct}%) | Blended 40/35/25 TP: +$${blendedUsd.toFixed(2)}`,
    ].join('\n')
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <Panel
      title={`Scalp position sizer · ${TF_LABEL[card.tf]}`}
      icon={<Calculator className="size-3.5" />}
      action={
        <Button size="xs" variant="ghost" onClick={handleCopy} disabled={!dir || !rawEntry} className="h-6 gap-1 px-2 font-mono text-[9px] text-primary">
          {copied ? <Check className="size-3 text-positive" /> : <Copy className="size-3" />}
          {copied ? 'COPIED' : 'COPY PLAN'}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 p-3.5">
        {/* Entry Mode Selector */}
        <div className="grid grid-cols-2 gap-1 rounded border border-border bg-background p-0.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setEntryMode('ideal')}
            className={cn('rounded py-1 transition-colors', entryMode === 'ideal' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground')}
          >
            Ideal Limit ({px(sig?.ideal_entry ?? pv?.ideal)})
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('market')}
            className={cn('rounded py-1 transition-colors', entryMode === 'market' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground')}
          >
            Close Entry ({px(sig?.entry_price ?? pv?.entry)})
          </button>
        </div>

        {/* Account Equity & Risk Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="xau-equity" className="mb-1 block text-[9px] tracking-wider text-muted-foreground uppercase">
              Account Equity ($)
            </label>
            <input
              id="xau-equity"
              type="number"
              min={100}
              step={500}
              value={equity}
              onChange={e => setEquity(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-full rounded border border-input bg-background px-2.5 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="xau-risk" className="mb-1 block text-[9px] tracking-wider text-muted-foreground uppercase">
              Risk / Trade (%)
            </label>
            <input
              id="xau-risk"
              type="number"
              min={0.1}
              max={10}
              step={0.25}
              value={riskPct}
              onChange={e => setRiskPct(Math.max(0.05, Math.min(25, Number(e.target.value) || 0.5)))}
              className="h-8 w-full rounded border border-input bg-background px-2.5 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1">
            {RISK_PRESETS.map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setRiskPct(r)}
                className={cn('rounded border px-1.5 py-0.5 font-mono text-[9px]', riskPct === r ? 'border-primary/50 bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
              >
                {r}%
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {LEV_PRESETS.map(lev => (
              <button
                key={lev}
                type="button"
                onClick={() => setLeverage(lev)}
                className={cn('rounded border px-1.5 py-0.5 font-mono text-[9px]', leverage === lev ? 'border-primary/50 bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
              >
                {lev}×
              </button>
            ))}
          </div>
        </div>

        {/* Computed Sizing Readout */}
        {!dir || !rawEntry ? (
          <div className="rounded border border-border bg-secondary/20 px-3 py-5 text-center font-mono text-[10px] text-muted-foreground">
            Waiting for directional close levels on {TF_LABEL[card.tf]}...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 rounded-md border border-primary/25 bg-primary/5 p-2.5 font-mono">
              <div>
                <div className="font-sans text-[8px] tracking-wider text-muted-foreground uppercase">POSITION SIZE</div>
                <div className="mt-0.5 text-sm font-semibold text-primary tabular-nums">{num(actualXau, 3)} XAU</div>
                <div className="text-[9px] text-muted-foreground">{contracts.toLocaleString()} OKX cts</div>
              </div>
              <div className="text-right">
                <div className="font-sans text-[8px] tracking-wider text-muted-foreground uppercase">NOTIONAL / MARGIN</div>
                <div className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">${Math.round(notionalUsd).toLocaleString()}</div>
                <div className={cn('text-[9px]', marginPctOfEq > 85 ? 'text-negative' : 'text-muted-foreground')}>
                  Margin ${Math.round(marginUsd).toLocaleString()} ({marginPctOfEq.toFixed(0)}%)
                </div>
              </div>
            </div>

            <div className="divide-y divide-border font-mono text-[10px] tabular-nums">
              <div className="flex justify-between py-1.5">
                <span className="font-sans text-muted-foreground">Stop Risk (incl. OKX fees)</span>
                <span className="text-negative">−${actualRiskUsd.toFixed(2)} ({stopDist.toFixed(2)} pts)</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="font-sans text-muted-foreground">Est. Isolated Liq ({leverage}×)</span>
                <span className="text-foreground">{px(estLiq, 2)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="font-sans text-muted-foreground">TP1 / TP2 / TP3 Full Net</span>
                <span className="text-positive">
                  +${tp1Usd.toFixed(0)} / +${tp2Usd.toFixed(0)} / +${tp3Usd.toFixed(0)}
                </span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="flex items-center gap-1 font-sans text-foreground">
                  <Scale className="size-3 text-primary" aria-hidden="true" />
                  Scale-Out 40/35/25 Net
                </span>
                <span className="font-semibold text-positive">+${blendedUsd.toFixed(2)}</span>
              </div>
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}

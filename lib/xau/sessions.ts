import type { SessionIntel, SessionRange, XBar } from './types'

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

const emptyRange = (): SessionRange => ({ high: null, low: null, open: null, sweptHigh: false, sweptLow: false })

export const emptySessionIntel = (): SessionIntel => ({
  activeLabel: 'SYNCING...',
  shortLabel: 'SYNC',
  isKillzone: false,
  volatilityTag: 'LOW',
  nextEvent: '—',
  asian: emptyRange(),
  london: emptyRange(),
  newYork: emptyRange(),
})

function buildSessionRange(bars: XBar[], startMs: number, endMs: number, nowMs: number, price: number): SessionRange {
  let high = -Infinity
  let low = Infinity
  let open: number | null = null
  for (const b of bars) {
    if (b.ts < startMs || b.ts >= endMs) continue
    if (open === null) open = b.open
    if (b.high > high) high = b.high
    if (b.low < low) low = b.low
  }
  if (!Number.isFinite(high)) return emptyRange()
  const finished = nowMs >= endMs
  let sweptHigh = false
  let sweptLow = false
  if (finished && price > 0) {
    for (const b of bars) {
      if (b.ts < endMs) continue
      if (b.high > high) sweptHigh = true
      if (b.low < low) sweptLow = true
    }
  }
  return { high, low, open, sweptHigh, sweptLow }
}

/**
 * Institutional XAU/USD gold session classifier & killzone clock (UTC).
 *  - Asian Range: 00:00–08:00 UTC (liquidity build)
 *  - London Open Killzone: 07:00–10:00 UTC (Judas sweep)
 *  - London Session: 08:00–16:00 UTC (expansion)
 *  - London/NY Overlap & PM Gold Fix: 12:00–16:00 UTC (peak volatility)
 *  - New York Session: 13:00–21:00 UTC (continuation/reversal)
 */
export function computeSessionIntel(bars1m: XBar[], nowMs: number, price: number): SessionIntel {
  if (!nowMs) return emptySessionIntel()
  const d = new Date(nowMs)
  const minsUtc = d.getUTCHours() * 60 + d.getUTCMinutes()
  const h = minsUtc / 60

  let activeLabel = 'ROLLOVER / THIN'
  let shortLabel = 'OFF-HRS'
  let isKillzone = false
  let volatilityTag: SessionIntel['volatilityTag'] = 'LOW'
  let nextTargetHour = 0
  let nextName = 'Asian Open'

  if (h >= 12 && h < 16) {
    activeLabel = 'LDN / NY OVERLAP · PM FIX'
    shortLabel = 'NY OVERLAP'
    isKillzone = true
    volatilityTag = 'PEAK'
    nextTargetHour = 16
    nextName = 'London Close'
  } else if (h >= 7 && h < 10) {
    activeLabel = 'LONDON OPEN KILLZONE'
    shortLabel = 'LDN KZ'
    isKillzone = true
    volatilityTag = 'PEAK'
    nextTargetHour = 12
    nextName = 'NY Overlap'
  } else if (h >= 10 && h < 12) {
    activeLabel = 'LONDON MID-SESSION'
    shortLabel = 'LONDON'
    isKillzone = false
    volatilityTag = 'ELEVATED'
    nextTargetHour = 12
    nextName = 'NY Overlap'
  } else if (h >= 16 && h < 21) {
    activeLabel = 'NEW YORK PM SESSION'
    shortLabel = 'NEW YORK'
    isKillzone = false
    volatilityTag = 'ELEVATED'
    nextTargetHour = 21
    nextName = 'NY Close'
  } else if (h >= 0 && h < 7) {
    activeLabel = 'ASIAN LIQUIDITY BUILD'
    shortLabel = 'ASIAN'
    isKillzone = false
    volatilityTag = 'LOW'
    nextTargetHour = 7
    nextName = 'London KZ'
  } else {
    activeLabel = 'POST-NY ROLLOVER'
    shortLabel = 'ROLLOVER'
    isKillzone = false
    volatilityTag = 'LOW'
    nextTargetHour = 24
    nextName = '00:00 UTC Reset'
  }

  const minsLeft = Math.max(0, Math.round(nextTargetHour * 60 - minsUtc))
  const hh = Math.floor(minsLeft / 60)
  const mm = minsLeft % 60
  const nextEvent = `${nextName} in ${hh > 0 ? `${hh}h ${String(mm).padStart(2, '0')}m` : `${mm}m`}`

  const today0 = Math.floor(nowMs / DAY_MS) * DAY_MS
  const todays = bars1m.filter(b => b.ts >= today0)

  return {
    activeLabel,
    shortLabel,
    isKillzone,
    volatilityTag,
    nextEvent,
    asian: buildSessionRange(todays, today0, today0 + 8 * HOUR_MS, nowMs, price),
    london: buildSessionRange(todays, today0 + 8 * HOUR_MS, today0 + 16 * HOUR_MS, nowMs, price),
    newYork: buildSessionRange(todays, today0 + 13 * HOUR_MS, today0 + 21 * HOUR_MS, nowMs, price),
  }
}

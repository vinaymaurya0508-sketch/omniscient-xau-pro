import type { AlertKind } from './types'

let ctx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) ctx = new Ctor()
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  return ctx
}

/** Synthesize crisp institutional trading desk chimes without external audio files. */
export function playAlertChime(kind: AlertKind) {
  const audio = getAudioContext()
  if (!audio) return
  const now = audio.currentTime

  const notes: Record<AlertKind, { freq: number; delay: number; dur: number; gain: number; type: OscillatorType }[]> = {
    LOCK: [
      { freq: 587.33, delay: 0, dur: 0.12, gain: 0.08, type: 'triangle' },
      { freq: 880, delay: 0.09, dur: 0.22, gain: 0.09, type: 'triangle' },
    ],
    TP: [
      { freq: 659.25, delay: 0, dur: 0.1, gain: 0.07, type: 'sine' },
      { freq: 783.99, delay: 0.08, dur: 0.1, gain: 0.07, type: 'sine' },
      { freq: 1046.5, delay: 0.16, dur: 0.22, gain: 0.08, type: 'sine' },
    ],
    SL: [
      { freq: 349.23, delay: 0, dur: 0.14, gain: 0.07, type: 'sawtooth' },
      { freq: 261.63, delay: 0.12, dur: 0.2, gain: 0.06, type: 'sine' },
    ],
    SWEEP: [
      { freq: 740, delay: 0, dur: 0.14, gain: 0.07, type: 'triangle' },
      { freq: 740, delay: 0.16, dur: 0.14, gain: 0.07, type: 'triangle' },
    ],
    WHALE: [
      { freq: 440, delay: 0, dur: 0.15, gain: 0.06, type: 'sine' },
    ],
  }

  for (const n of notes[kind]) {
    const osc = audio.createOscillator()
    const g = audio.createGain()
    osc.type = n.type
    osc.frequency.setValueAtTime(n.freq, now + n.delay)
    g.gain.setValueAtTime(0.0001, now + n.delay)
    g.gain.exponentialRampToValueAtTime(n.gain, now + n.delay + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur)
    osc.connect(g)
    g.connect(audio.destination)
    osc.start(now + n.delay)
    osc.stop(now + n.delay + n.dur + 0.02)
  }
}

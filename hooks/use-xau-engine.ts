'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { acquireEngine, releaseEngine, type EngineSnapshot, type XauEngine } from '@/lib/xau/engine'
import { playAlertChime } from '@/lib/xau/audio'
import type { TransportPreference } from '@/lib/xau/socket'

const noopSubscribe = () => () => {}
const nullSnapshot = () => null

export function useXauEngine(soundEnabled = false): {
  snapshot: EngineSnapshot | null
  forceResync: () => void
  setTransportPreference: (pref: TransportPreference) => void
} {
  const [engine, setEngine] = useState<XauEngine | null>(null)

  useEffect(() => {
    const instance = acquireEngine()
    setEngine(instance)
    return () => releaseEngine()
  }, [])

  useEffect(() => {
    if (!engine || !soundEnabled) return
    return engine.subscribeAlerts(alert => {
      playAlertChime(alert.kind)
    })
  }, [engine, soundEnabled])

  const snapshot = useSyncExternalStore(
    engine?.subscribe ?? noopSubscribe,
    engine?.getSnapshot ?? nullSnapshot,
    nullSnapshot,
  )

  return {
    snapshot,
    forceResync: () => engine?.forceResync(),
    setTransportPreference: (pref: TransportPreference) => engine?.setTransportPreference(pref),
  }
}

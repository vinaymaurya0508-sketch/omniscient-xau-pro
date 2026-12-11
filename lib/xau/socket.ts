const connectStamps: number[] = []

/** OKX allows 3 WebSocket connection attempts per second per IP; space attempts across both sockets. */
function connectDelay() {
  const now = Date.now()
  while (connectStamps.length && now - connectStamps[0] >= 1000) connectStamps.shift()
  if (connectStamps.length < 3) { connectStamps.push(now); return 0 }
  return 1000 - (now - connectStamps[0]) + 15
}

export type SocketState = 'idle' | 'connecting' | 'open' | 'closed'
export type SocketTransport = 'ws-443' | 'ws-8443' | 'sse-relay'
export type TransportPreference = 'auto' | 'direct' | 'relay'

type Options = {
  name: 'business' | 'public'
  urls: readonly string[]
  subscribe: object
  onMessage: (data: string) => void
  onOpen: (isReconnect: boolean) => void
  onClose: () => void
}

const CONNECT_TIMEOUT_MS = 7000
const IDLE_PING_MS = 15_000
const PONG_DEADLINE_MS = 8_000
const HEARTBEAT_CHECK_MS = 3000

/**
 * Self-healing OKX dual-transport stream:
 *  - Primary: direct WebSocket on port 443 (with 8443 fallback)
 *  - Automatic failover: same-origin Server-Sent Events relay (/api/okx/stream) when direct WS is ISP-blocked
 *  - Built-in connection timeout + immediate ping/pong keepalive active from Step 0 onward
 */
export class OkxSocket {
  state: SocketState = 'idle'
  transport: SocketTransport = 'ws-443'
  preference: TransportPreference = 'auto'
  lastFrameAt = 0
  pingSentAt = 0
  pingDeadlineMs = 0
  reconnects = 0
  url = ''
  framesPerSec = 0
  private ws: WebSocket | null = null
  private es: EventSource | null = null
  private failures = 0
  private directFailures = 0
  private urlIndex = 0
  private openedOnce = false
  private stopped = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private connectTimer: ReturnType<typeof setTimeout> | undefined
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined
  private frameWindow: number[] = []

  constructor(private readonly opts: Options) {}

  start() {
    this.stopped = false
    this.startHeartbeat()
    this.connect()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.timer)
    clearTimeout(this.connectTimer)
    clearInterval(this.heartbeatTimer)
    this.heartbeatTimer = undefined
    this.teardownActive()
    this.state = 'closed'
  }

  setPreference(pref: TransportPreference) {
    if (this.preference === pref) return
    this.preference = pref
    this.directFailures = 0
    this.failures = 0
    this.urlIndex = 0
    if (!this.stopped) {
      this.teardownActive()
      clearTimeout(this.timer)
      this.connect()
    }
  }

  private teardownActive() {
    const ws = this.ws
    const es = this.es
    this.ws = null
    this.es = null
    this.pingSentAt = 0
    clearTimeout(this.connectTimer)
    if (ws) {
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null
      try { ws.close() } catch { /* ignore */ }
    }
    if (es) {
      es.onopen = es.onmessage = es.onerror = null
      try { es.close() } catch { /* ignore */ }
    }
  }

  private recordFrame() {
    const now = Date.now()
    this.lastFrameAt = now
    this.pingSentAt = 0
    this.frameWindow.push(now)
    const cutoff = now - 3000
    while (this.frameWindow.length && this.frameWindow[0] < cutoff) this.frameWindow.shift()
    this.framesPerSec = Math.round((this.frameWindow.length / 3) * 10) / 10
  }

  private shouldUseRelay() {
    if (this.preference === 'relay') return true
    if (this.preference === 'direct') return false
    return this.directFailures >= 2
  }

  private connect() {
    if (this.stopped) return
    this.teardownActive()

    if (this.shouldUseRelay() && typeof EventSource !== 'undefined') {
      this.connectRelay()
      return
    }

    const wait = connectDelay()
    if (wait > 0) {
      this.timer = setTimeout(() => this.connect(), wait)
      return
    }

    this.state = 'connecting'
    this.url = this.opts.urls[this.urlIndex % this.opts.urls.length]
    this.transport = this.url.includes(':8443') ? 'ws-8443' : 'ws-443'

    let ws: WebSocket
    try {
      ws = new WebSocket(this.url)
    } catch {
      this.directFailures++
      this.scheduleReconnect()
      return
    }

    this.ws = ws
    this.connectTimer = setTimeout(() => {
      if (this.ws === ws && ws.readyState === WebSocket.CONNECTING) {
        this.directFailures++
        this.teardownActive()
        this.state = 'closed'
        this.opts.onClose()
        this.scheduleReconnect()
      }
    }, CONNECT_TIMEOUT_MS)

    ws.onopen = () => {
      if (this.ws !== ws) return
      clearTimeout(this.connectTimer)
      this.state = 'open'
      this.failures = 0
      this.directFailures = 0
      this.lastFrameAt = Date.now()
      this.pingSentAt = 0
      ws.send(JSON.stringify(this.opts.subscribe))
      const reconnect = this.openedOnce
      this.openedOnce = true
      this.opts.onOpen(reconnect)
    }

    ws.onmessage = event => {
      if (this.ws !== ws) return
      this.recordFrame()
      if (event.data === 'pong') return
      this.opts.onMessage(String(event.data))
    }

    ws.onerror = () => {
      if (this.ws !== ws) return
      if (!this.openedOnce || this.state === 'connecting') this.directFailures++
      try { ws.close() } catch { /* ignore */ }
    }

    ws.onclose = () => {
      if (this.ws !== ws) return
      clearTimeout(this.connectTimer)
      this.ws = null
      const wasOpen = this.state === 'open'
      this.state = 'closed'
      this.opts.onClose()
      if (this.stopped) return
      if (!wasOpen) this.directFailures++
      this.urlIndex++
      this.scheduleReconnect()
    }
  }

  private connectRelay() {
    if (this.stopped) return
    this.state = 'connecting'
    this.transport = 'sse-relay'
    this.url = `/api/okx/stream?channel=${this.opts.name}`
    const es = new EventSource(this.url)
    this.es = es

    const markReady = () => {
      if (this.es !== es || this.state === 'open') return
      this.state = 'open'
      this.failures = 0
      this.lastFrameAt = Date.now()
      const reconnect = this.openedOnce
      this.openedOnce = true
      this.opts.onOpen(reconnect)
    }

    es.addEventListener('ready', markReady)
    es.onopen = markReady
    es.onmessage = event => {
      if (this.es !== es) return
      if (this.state !== 'open') markReady()
      this.recordFrame()
      this.opts.onMessage(String(event.data))
    }
    es.onerror = () => {
      if (this.es !== es) return
      this.teardownActive()
      this.state = 'closed'
      this.opts.onClose()
      if (!this.stopped) this.scheduleReconnect()
    }
  }

  private scheduleReconnect() {
    if (this.stopped) return
    const backoff = Math.min(15_000, 700 * 1.8 ** Math.min(this.failures++, 6))
    this.reconnects++
    this.timer = setTimeout(() => this.connect(), Math.round(backoff))
  }

  private startHeartbeat() {
    clearInterval(this.heartbeatTimer)
    this.heartbeatTimer = setInterval(() => {
      if (this.stopped || this.state !== 'open') return
      const now = Date.now()
      const idle = now - this.lastFrameAt

      if (this.transport === 'sse-relay') {
        if (idle > 32_000) this.forceReconnect()
        return
      }

      if (this.pingSentAt) {
        if (now - this.pingSentAt > this.pingDeadlineMs) {
          this.forceReconnect()
        }
      } else if (idle >= IDLE_PING_MS) {
        this.sendPing(PONG_DEADLINE_MS)
      }
    }, HEARTBEAT_CHECK_MS)
  }

  sendPing(deadlineMs: number) {
    if (this.ws?.readyState !== WebSocket.OPEN) return
    try {
      this.ws.send('ping')
      this.pingSentAt = Date.now()
      this.pingDeadlineMs = deadlineMs
    } catch {
      this.forceReconnect()
    }
  }

  forceReconnect() {
    if (this.stopped) return
    this.teardownActive()
    this.state = 'closed'
    this.opts.onClose()
    this.scheduleReconnect()
  }
}

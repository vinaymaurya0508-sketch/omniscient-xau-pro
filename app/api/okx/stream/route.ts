import type { NextRequest } from 'next/server'
import { INDEX_ID, INST_ID, OKX_BAR, TFS, WS_URLS } from '@/lib/xau/constants'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function buildSubscribePayload(channel: 'business' | 'public') {
  if (channel === 'business') {
    return {
      op: 'subscribe',
      args: TFS.map(tf => ({ channel: `candle${OKX_BAR[tf]}`, instId: INST_ID })),
    }
  }
  return {
    op: 'subscribe',
    args: [
      { channel: 'bbo-tbt', instId: INST_ID },
      { channel: 'books5', instId: INST_ID },
      { channel: 'tickers', instId: INST_ID },
      { channel: 'trades', instId: INST_ID },
      { channel: 'liquidation-orders', instType: 'SWAP' },
      { channel: 'mark-price', instId: INST_ID },
      { channel: 'index-tickers', instId: INDEX_ID },
      { channel: 'funding-rate', instId: INST_ID },
      { channel: 'open-interest', instId: INST_ID },
    ],
  }
}

export async function GET(request: NextRequest) {
  const channel = request.nextUrl.searchParams.get('channel')
  if (channel !== 'business' && channel !== 'public') {
    return new Response(JSON.stringify({ error: 'Invalid channel' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const encoder = new TextEncoder()
  const urls = WS_URLS[channel]
  const subscribePayload = JSON.stringify(buildSubscribePayload(channel))

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let ws: WebSocket | null = null
      let closed = false
      let urlIndex = 0
      let pingTimer: ReturnType<typeof setInterval> | undefined
      let commentTimer: ReturnType<typeof setInterval> | undefined
      let retryTimer: ReturnType<typeof setTimeout> | undefined
      let lastPongAt = Date.now()

      const enqueue = (chunk: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(chunk))
        } catch {
          cleanup()
        }
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        clearInterval(pingTimer)
        clearInterval(commentTimer)
        clearTimeout(retryTimer)
        try { ws?.close() } catch { /* ignore */ }
        ws = null
        try { controller.close() } catch { /* ignore */ }
      }

      const connect = () => {
        if (closed) return
        const url = urls[urlIndex % urls.length]
        try {
          const sock = new WebSocket(url)
          ws = sock

          sock.onopen = () => {
            if (closed || ws !== sock) { sock.close(); return }
            lastPongAt = Date.now()
            sock.send(subscribePayload)
            enqueue(`event: ready\ndata: ${JSON.stringify({ channel, url })}\n\n`)
          }

          sock.onmessage = event => {
            if (closed || ws !== sock) return
            lastPongAt = Date.now()
            const raw = String(event.data)
            if (raw === 'pong') return
            enqueue(`data: ${raw}\n\n`)
          }

          sock.onerror = () => {
            try { sock.close() } catch { /* ignore */ }
          }

          sock.onclose = () => {
            if (closed || ws !== sock) return
            ws = null
            urlIndex++
            enqueue(`event: reconnecting\ndata: ${JSON.stringify({ channel })}\n\n`)
            retryTimer = setTimeout(connect, 1200)
          }
        } catch {
          urlIndex++
          retryTimer = setTimeout(connect, 1500)
        }
      }

      pingTimer = setInterval(() => {
        if (closed || !ws || ws.readyState !== WebSocket.OPEN) return
        if (Date.now() - lastPongAt > 28_000) {
          try { ws.close() } catch { /* ignore */ }
          return
        }
        try { ws.send('ping') } catch { /* ignore */ }
      }, 16_000)

      commentTimer = setInterval(() => {
        enqueue(': keepalive\n\n')
      }, 12_000)

      request.signal.addEventListener('abort', cleanup, { once: true })
      connect()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}

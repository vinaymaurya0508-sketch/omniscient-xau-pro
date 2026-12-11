import { RATE_LIMITS, REST_DIRECT_BASE, REST_PROXY_BASE, type RateBucket } from './constants'

const WINDOW_MS = 2000
const REQUEST_TIMEOUT_MS = 14_000
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Independent sliding-window token bucket per OKX endpoint. */
class SlidingWindow {
  private stamps: number[] = []
  constructor(private readonly max: number) {}
  async acquire() {
    for (;;) {
      const now = Date.now()
      while (this.stamps.length && now - this.stamps[0] >= WINDOW_MS) this.stamps.shift()
      if (this.stamps.length < this.max) { this.stamps.push(now); return }
      await sleep(WINDOW_MS - (now - this.stamps[0]) + 5)
    }
  }
}

const buckets = Object.fromEntries(Object.entries(RATE_LIMITS).map(([key, max]) => [key, new SlidingWindow(max)])) as Record<RateBucket, SlidingWindow>
let haltUntil = 0

export type RestRoute = 'proxy' | 'direct'
const restTelemetry = {
  route: 'proxy' as RestRoute,
  host: 'app.okx.com',
  lastRttMs: 0,
  retries: 0,
  timeoutsRecovered: 0,
}

export const getRestTelemetry = () => ({ ...restTelemetry })

export class OkxError extends Error {}

function isAbortOrTimeout(err: unknown) {
  if (!(err instanceof Error)) return false
  return err.name === 'TimeoutError' || err.name === 'AbortError' || /timed out|abort/i.test(err.message)
}

/**
 * GET an OKX V5 public endpoint through the resilient same-origin multi-host proxy first
 * (avoiding ISP blocks & CORS stalls), with automatic direct-OKX fallback and full timeout/network retry.
 */
export async function okxGet<T>(path: string, bucket: RateBucket, critical = true): Promise<T[]> {
  const bases: { base: string; route: RestRoute }[] =
    restTelemetry.route === 'proxy'
      ? [{ base: REST_PROXY_BASE, route: 'proxy' }, { base: REST_DIRECT_BASE, route: 'direct' }]
      : [{ base: REST_DIRECT_BASE, route: 'direct' }, { base: REST_PROXY_BASE, route: 'proxy' }]

  let lastErr: Error = new OkxError(`OKX request failed on ${path.split('?')[0]}`)

  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = haltUntil - Date.now()
    if (wait > 0) {
      if (!critical) throw new OkxError('Rate-limit back-off active; non-critical request skipped')
      await sleep(wait)
    }
    await buckets[bucket].acquire()

    const target = bases[attempt % bases.length]
    const t0 = Date.now()

    let response: Response
    try {
      response = await fetch(`${target.base}/${path}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (err) {
      restTelemetry.retries++
      if (isAbortOrTimeout(err)) restTelemetry.timeoutsRecovered++
      lastErr = new OkxError(
        isAbortOrTimeout(err)
          ? `Timeout on ${path.split('?')[0]} (${target.route}); retrying`
          : err instanceof Error ? err.message : `Network error on ${path.split('?')[0]}`,
      )
      await sleep(300 * (attempt + 1))
      continue
    }

    const rtt = Date.now() - t0
    let body: { code?: string; msg?: string; data?: T[] } = {}
    try {
      body = await response.json()
    } catch {
      /* handled below */
    }

    if (response.status === 429 || body.code === '50011') {
      const retryAfter = Number.parseInt(response.headers.get('Retry-After') ?? '3', 10)
      haltUntil = Date.now() + Math.min(10, Number.isFinite(retryAfter) ? retryAfter : 3) * 1000
      restTelemetry.retries++
      lastErr = new OkxError(`OKX rate limit on ${path.split('?')[0]}`)
      continue
    }

    if (response.status >= 500) {
      restTelemetry.retries++
      lastErr = new OkxError(`OKX HTTP ${response.status} on ${path.split('?')[0]}`)
      await sleep(350 * (attempt + 1))
      continue
    }

    if (!response.ok) {
      throw new OkxError(body.msg || `OKX HTTP ${response.status} on ${path.split('?')[0]}`)
    }
    if (body.code !== '0' || !Array.isArray(body.data)) {
      throw new OkxError(body.msg || `OKX error ${body.code} on ${path.split('?')[0]}`)
    }

    restTelemetry.route = target.route
    restTelemetry.host = response.headers.get('x-okx-host') || (target.route === 'direct' ? 'www.okx.com' : restTelemetry.host)
    restTelemetry.lastRttMs = Number.parseInt(response.headers.get('x-okx-rtt') ?? '', 10) || rtt
    return body.data
  }

  throw lastErr
}

export const isRateHalted = () => Date.now() < haltUntil

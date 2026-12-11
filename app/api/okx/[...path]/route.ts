import { NextResponse, type NextRequest } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const OKX_HOSTS = [
  'https://app.okx.com/api/v5',
  'https://www.okx.com/api/v5',
  'https://my.okx.com/api/v5',
] as const

const ALLOWED_PATHS = new Set([
  'public/time',
  'public/instruments',
  'public/open-interest',
  'public/funding-rate-history',
  'market/candles',
  'market/history-candles',
  'market/trades',
  'market/history-trades',
  'market/books',
  'market/ticker',
  'rubik/stat/contracts/long-short-account-ratio',
])

const ALLOWED_PARAMS = new Set([
  'instId',
  'instType',
  'bar',
  'limit',
  'after',
  'before',
  'type',
  'sz',
  'ccy',
  'period',
])

const SAFE_VALUE = /^[A-Za-z0-9._-]{1,32}$/

let preferredHostIdx = 0

function orderedHosts() {
  const out: { host: string; idx: number }[] = []
  for (let i = 0; i < OKX_HOSTS.length; i++) {
    const idx = (preferredHostIdx + i) % OKX_HOSTS.length
    out.push({ host: OKX_HOSTS[idx], idx })
  }
  return out
}

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params
  const joined = (segments ?? []).join('/')

  if (!ALLOWED_PATHS.has(joined)) {
    return NextResponse.json({ code: '40300', msg: 'Endpoint not allowlisted', data: [] }, { status: 403 })
  }

  const sanitized = new URLSearchParams()
  for (const [key, value] of request.nextUrl.searchParams.entries()) {
    if (!ALLOWED_PARAMS.has(key) || !SAFE_VALUE.test(value)) {
      return NextResponse.json({ code: '40000', msg: `Invalid query parameter: ${key}`, data: [] }, { status: 400 })
    }
    sanitized.set(key, value)
  }

  const qs = sanitized.toString()
  const suffix = qs ? `${joined}?${qs}` : joined

  let lastStatus = 504
  let lastError = 'All OKX upstream hosts timed out'

  for (const { host, idx } of orderedHosts()) {
    const t0 = Date.now()
    try {
      const upstream = await fetch(`${host}/${suffix}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Omniscient-XAU-Terminal/19.0',
        },
        signal: AbortSignal.timeout(6500),
      })
      const rtt = Date.now() - t0
      const text = await upstream.text()

      if (upstream.status === 429) {
        return new NextResponse(text, {
          status: 429,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': upstream.headers.get('Retry-After') ?? '3',
            'x-okx-host': new URL(host).hostname,
            'x-okx-rtt': String(rtt),
          },
        })
      }

      if (upstream.ok) {
        preferredHostIdx = idx
        return new NextResponse(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'x-okx-host': new URL(host).hostname,
            'x-okx-rtt': String(rtt),
          },
        })
      }

      lastStatus = upstream.status
      lastError = `OKX upstream HTTP ${upstream.status}`
      if (upstream.status >= 400 && upstream.status < 500) {
        return new NextResponse(text, {
          status: upstream.status,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'x-okx-host': new URL(host).hostname,
            'x-okx-rtt': String(rtt),
          },
        })
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Upstream fetch error'
    }
  }

  return NextResponse.json(
    { code: '50400', msg: lastError, data: [] },
    { status: lastStatus >= 500 ? lastStatus : 504, headers: { 'Cache-Control': 'no-store' } },
  )
}

import { NextResponse, type NextRequest } from 'next/server'
import { logger } from './core/monitoring/logger'

const sessionCookiePrefixes = [
  'authjs.session-token',
  '__Secure-authjs.session-token',
]

function hasSessionCookie(req: Request) {
  return req.headers.get('cookie')?.split(';').some((part) => {
    const name = part.trim().split('=', 1)[0]
    return sessionCookiePrefixes.some((prefix) => name === prefix || name.startsWith(`${prefix}.`))
  }) ?? false
}

/**
 * The proxy intentionally performs routing-only session presence checks.
 * Authoritative JWT verification, active-user/sessionVersion validation, and
 * role authorization stay on the Node server in the dashboard guards/actions.
 */
export default function proxy(req: NextRequest) {
  const startedAt = Date.now()
  const requestId = crypto.randomUUID()
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set('x-request-id', requestId)
  const hostname = (req.headers.get('host') ?? req.nextUrl.hostname).split(':')[0].toLowerCase()
  const isLoggedIn = hasSessionCookie(req)
  const isAuthRoute = req.nextUrl.pathname.startsWith('/login')
  const isDashboardRoute =
    req.nextUrl.pathname.startsWith('/dashboard') ||
    req.nextUrl.pathname.startsWith('/admin')
  const deprecatedDashboardPrefixes = [
    '/admin/kaderisasi',
    '/admin/membership',
    '/admin/complaints',
    '/admin/operations',
    '/admin/cms/analytics',
  ]
  const isApiRoute = req.nextUrl.pathname.startsWith('/api')
  const publicToDashboardHost = new Map([
    ['ikmicirebon.web.id', 'dashboard.ikmicirebon.web.id'],
    ['www.ikmicirebon.web.id', 'dashboard.ikmicirebon.web.id'],
    ['ikmicirebon.or.id', 'dashboard.ikmicirebon.or.id'],
    ['www.ikmicirebon.or.id', 'dashboard.ikmicirebon.or.id'],
    ['ikmicirebon.vercel.app', 'dashboard-ikmicirebon.vercel.app'],
  ])
  const dashboardHosts = new Set([
    'dashboard.ikmicirebon.web.id',
    'dashboard.ikmicirebon.or.id',
    'dashboard-ikmicirebon.vercel.app',
  ])
  const logRequest = (status?: number) => {
    logger.request({
      method: req.method,
      path: req.nextUrl.pathname,
      requestId,
      status,
      durationMs: Date.now() - startedAt,
    })
  }

  const withRequestId = <T extends Response>(response: T) => {
    response.headers.set('x-request-id', requestId)
    return response
  }
  const continueWithRequestId = () => withRequestId(NextResponse.next({
    request: { headers: requestHeaders },
  }))

  if (isApiRoute) {
    logRequest()
    return continueWithRequestId()
  }
  const withNoIndex = <T extends Response>(response: T) => {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    return withRequestId(response)
  }

  // Request Pamflet is a public-tool entry point on the same application.
  // Keeping this rewrite here avoids a second middleware/proxy entry point,
  // which Next.js 16 rejects during production builds.
  if (hostname.startsWith('request.') && !req.nextUrl.pathname.startsWith('/request-pamflet')) {
    if (req.nextUrl.pathname === '/robots.txt') {
      const response = new Response('User-agent: *\nDisallow: /\n', {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'X-Request-Id': requestId,
        },
      })
      logRequest(200)
      return response
    }
    const requestUrl = req.nextUrl.clone()
    requestUrl.pathname = `/request-pamflet${requestUrl.pathname}`
    const response = NextResponse.rewrite(requestUrl, { request: { headers: requestHeaders } })
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    logRequest()
    return withRequestId(response)
  }

  if (req.nextUrl.pathname.startsWith('/request-pamflet')) {
    const response = continueWithRequestId()
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    logRequest()
    return response
  }

  if (dashboardHosts.has(hostname) && req.nextUrl.pathname === '/') {
    logRequest(302)
    return withNoIndex(NextResponse.redirect(new URL('/admin', req.nextUrl)))
  }

  if (dashboardHosts.has(hostname) && !isAuthRoute && !isDashboardRoute) {
    logRequest(302)
    return withNoIndex(NextResponse.redirect(new URL('/admin', req.nextUrl)))
  }

  const dashboardHost = publicToDashboardHost.get(hostname)
  if (dashboardHost && (isAuthRoute || isDashboardRoute)) {
    const dashboardUrl = new URL(req.nextUrl)
    dashboardUrl.protocol = 'https:'
    dashboardUrl.hostname = dashboardHost
    logRequest(308)
    return withNoIndex(NextResponse.redirect(dashboardUrl, 308))
  }

  if (isAuthRoute) {
    logRequest()
    return withNoIndex(continueWithRequestId())
  }

  if (isDashboardRoute) {
    if (!isLoggedIn) {
      logRequest(302)
      const loginUrl = new URL('/login', req.nextUrl)
      loginUrl.searchParams.set('callbackUrl', req.nextUrl.pathname)
      return withNoIndex(NextResponse.redirect(loginUrl))
    }

    if (deprecatedDashboardPrefixes.some((prefix) => req.nextUrl.pathname.startsWith(prefix))) {
      logRequest(302)
      return withNoIndex(NextResponse.redirect(new URL('/admin', req.nextUrl)))
    }

    requestHeaders.set('x-dashboard-pathname', req.nextUrl.pathname)

    logRequest()
    return withNoIndex(continueWithRequestId())
  }

  logRequest()
  return continueWithRequestId()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}

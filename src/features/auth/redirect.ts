const DASHBOARD_ORIGIN = 'https://dashboard.invalid'

/** Return only a same-origin dashboard pathname, never an external redirect. */
export function getSafeDashboardReturnPath(candidate: unknown) {
  if (
    typeof candidate !== 'string'
    || candidate.length > 1024
    || !candidate.startsWith('/')
    || candidate.startsWith('//')
    || candidate.includes('\\')
    || /[\u0000-\u001f\u007f]/.test(candidate)
  ) return '/admin'

  try {
    const target = new URL(candidate, DASHBOARD_ORIGIN)
    if (target.origin !== DASHBOARD_ORIGIN) return '/admin'
    if (target.pathname !== '/admin' && !target.pathname.startsWith('/admin/')
      && target.pathname !== '/dashboard' && !target.pathname.startsWith('/dashboard/')) return '/admin'
    return target.pathname
  } catch {
    return '/admin'
  }
}

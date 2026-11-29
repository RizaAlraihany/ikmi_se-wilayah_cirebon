import 'server-only'

import { headers } from 'next/headers'
import { logger } from './logger'

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Return the proxy-issued ID only when the current HTTP context validates it. */
export async function requestIdLogContext() {
  try {
    const candidate = (await headers()).get('x-request-id')
    if (candidate && REQUEST_ID_PATTERN.test(candidate)) return { requestId: candidate }
  } catch {
    // Background jobs and non-request callers have no HTTP request context.
  }
  return {}
}

/** Log a sanitized server failure with the proxy-issued request ID when available. */
export async function logRequestError(error: unknown, context: Record<string, unknown>) {
  logger.error(error, { ...context, ...await requestIdLogContext() })
}

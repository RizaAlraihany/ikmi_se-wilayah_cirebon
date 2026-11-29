import 'server-only'

import { logRequestError } from '@/core/monitoring/request-error'

export type PublicReadResult<T> = {
  data: T
  unavailable: boolean
}

/** Keep public pages renderable when a read-only dependency is temporarily unavailable. */
export async function withPublicReadFallback<T>(
  operation: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<PublicReadResult<T>> {
  try {
    return { data: await read(), unavailable: false }
  } catch (error) {
    await logRequestError(error, { module: 'public', operation })
    return { data: fallback, unavailable: true }
  }
}

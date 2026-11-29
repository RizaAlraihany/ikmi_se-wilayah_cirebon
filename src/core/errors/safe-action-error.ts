import { ZodError } from 'zod'
import { logRequestError } from '@/core/monitoring/request-error'
import { RateLimitError } from '@/core/security/rate-limiter'
import { AppError } from './custom-errors'

/** Keeps expected validation/authorization feedback while hiding infrastructure details. */
export async function safeActionError(error: unknown, fallback: string, workflow: string) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message || 'Data tidak valid.'
  }
  if (error instanceof AppError && error.statusCode < 500) return error.message
  if (error instanceof RateLimitError) return error.message

  await logRequestError(error, { workflow })
  return fallback
}

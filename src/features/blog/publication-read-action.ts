'use server'

import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { env } from '@/core/config/env'
import { logRequestError } from '@/core/monitoring/request-error'
import { readClientIp } from '@/core/security/login-rate-limit'
import { RateLimitError, rateLimit } from '@/core/security/rate-limiter'
import { incrementPublicationRead } from './publication-read-count'

export async function recordPublicationRead(slug: string): Promise<number | null> {
  if (typeof slug !== 'string' || slug.length > 220 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) return null
  if (process.env.VERCEL_ENV === 'preview') return null

  try {
    const request = await headers()
    const ip = readClientIp(request.get('x-forwarded-for'), request.get('x-real-ip'))
    const key = createHmac('sha256', env.AUTH_SECRET).update(ip + ':' + slug).digest('hex')
    await rateLimit('publication-read:' + key, 20, 3600)
    return await incrementPublicationRead(slug)
  } catch (error) {
    if (!(error instanceof RateLimitError)) await logRequestError(error, { workflow: 'publications.record_read' })
    return null
  }
}

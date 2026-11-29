/** @jest-environment node */

import { NextRequest } from 'next/server'
import proxy from '@/proxy'

jest.mock('@/core/monitoring/logger', () => ({ logger: { request: jest.fn() } }))

describe('dashboard login return path', () => {
  it('carries the requested dashboard pathname to login without copying its query string', () => {
    const request = new NextRequest('https://dashboard.local/admin/campaign/pages?panel=edit')
    const response = proxy(request) as Response
    const location = response.headers.get('location')

    expect(location).not.toBeNull()
    const redirectUrl = new URL(location!)
    expect(redirectUrl.pathname).toBe('/login')
    expect(redirectUrl.searchParams.get('callbackUrl')).toBe('/admin/campaign/pages')
    expect(redirectUrl.searchParams.has('panel')).toBe(false)
    expect(response.headers.get('x-request-id')).toBe(loggerRequest().requestId)
  })

  it('forwards an unspoofable request ID and does not claim an API pass-through returned 200', () => {
    const request = new NextRequest('https://dashboard.local/api/cron/writing-document-cleanup', {
      headers: { 'x-request-id': 'caller-controlled-value' },
    })
    const response = proxy(request) as Response
    const log = loggerRequest()

    expect(response.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/i)
    expect(response.headers.get('x-request-id')).not.toBe('caller-controlled-value')
    expect(log.requestId).toBe(response.headers.get('x-request-id'))
    expect(log.status).toBeUndefined()
  })
})

function loggerRequest() {
  const mockedLogger = jest.requireMock('@/core/monitoring/logger') as { logger: { request: jest.Mock } }
  return mockedLogger.logger.request.mock.calls[mockedLogger.logger.request.mock.calls.length - 1]?.[0]
}

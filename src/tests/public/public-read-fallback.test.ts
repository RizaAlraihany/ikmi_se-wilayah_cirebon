jest.mock('server-only', () => ({}))
jest.mock('@/core/monitoring/request-error', () => ({
  logRequestError: jest.fn().mockResolvedValue(undefined),
}))

import { logRequestError } from '@/core/monitoring/request-error'
import { withPublicReadFallback } from '@/features/public/public-read-fallback'

const mockedLogRequestError = jest.mocked(logRequestError)

describe('withPublicReadFallback', () => {
  beforeEach(() => mockedLogRequestError.mockClear())

  it('returns the read value without logging on success', async () => {
    const result = await withPublicReadFallback('homepage.agendas', async () => ['agenda'], [])

    expect(result).toEqual({ data: ['agenda'], unavailable: false })
    expect(mockedLogRequestError).not.toHaveBeenCalled()
  })

  it('returns the fallback and logs the failed operation', async () => {
    const error = new Error('database unavailable')
    const result = await withPublicReadFallback('homepage.agendas', async () => {
      throw error
    }, [])

    expect(result).toEqual({ data: [], unavailable: true })
    expect(mockedLogRequestError).toHaveBeenCalledWith(error, {
      module: 'public',
      operation: 'homepage.agendas',
    })
  })
})

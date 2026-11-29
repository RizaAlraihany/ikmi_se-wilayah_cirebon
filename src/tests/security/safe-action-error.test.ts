import { safeActionError } from '@/core/errors/safe-action-error'
import { ValidationError } from '@/core/errors/custom-errors'
import { logger } from '@/core/monitoring/logger'
import { headers } from 'next/headers'

jest.mock('@/core/monitoring/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('next/headers', () => ({ headers: jest.fn() }))

describe('safe server-action errors', () => {
  it('preserves expected validation feedback without reading request context', async () => {
    await expect(safeActionError(new ValidationError('Judul tidak valid.'), 'Gagal.', 'test.validation'))
      .resolves
      .toBe('Judul tidak valid.')
  })

  it('logs a sanitized infrastructure failure with the validated request ID', async () => {
    const error = new Error('password=secret database statement failed at C:\\internal\\server.ts')
    const requestId = '31e3e2a2-cfe2-49d1-9c90-263de4d18ac2'
    jest.mocked(headers).mockResolvedValue({ get: (name: string) => name === 'x-request-id' ? requestId : null } as never)

    await expect(safeActionError(error, 'Permintaan belum dapat diproses.', 'test.infrastructure'))
      .resolves
      .toBe('Permintaan belum dapat diproses.')
    expect(logger.error).toHaveBeenCalledWith(error, { workflow: 'test.infrastructure', requestId })
  })

  it('keeps background error logging available when no request context exists', async () => {
    const error = new Error('private details')
    jest.mocked(headers).mockRejectedValue(new Error('No request context'))

    await expect(safeActionError(error, 'Gagal.', 'test.background')).resolves.toBe('Gagal.')
    expect(logger.error).toHaveBeenCalledWith(error, { workflow: 'test.background' })
  })
})

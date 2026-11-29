jest.mock('server-only', () => ({}))
jest.mock('@/core/database/prisma', () => ({
  prisma: { post: { findMany: jest.fn() } },
}))
jest.mock('@/core/monitoring/request-error', () => ({
  logRequestError: jest.fn().mockResolvedValue(undefined),
}))

import { prisma } from '@/core/database/prisma'
import { logRequestError } from '@/core/monitoring/request-error'
import sitemap from '@/app/sitemap'

const mockedFindMany = jest.mocked(prisma.post.findMany)
const mockedLogRequestError = jest.mocked(logRequestError)

describe('public sitemap database fallback', () => {
  beforeEach(() => {
    mockedFindMany.mockReset()
    mockedLogRequestError.mockClear()
  })

  it('keeps static public routes and logs the sanitized publication-query failure', async () => {
    const error = new Error('private database diagnostic must not enter the log context')
    mockedFindMany.mockRejectedValueOnce(error)

    const result = await sitemap()

    expect(result.map((entry) => new URL(entry.url).pathname)).toEqual([
      '/',
      '/tentang',
      '/struktur',
      '/kegiatan',
      '/publikasi',
      '/gabung',
      '/kontak',
    ])
    expect(mockedLogRequestError).toHaveBeenCalledWith(error, {
      module: 'seo',
      operation: 'sitemap.publications',
    })
  })
})

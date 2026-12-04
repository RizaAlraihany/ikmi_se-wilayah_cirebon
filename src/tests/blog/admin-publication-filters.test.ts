import { prismaMock } from '../prisma-mock'
import { postQueries } from '@/features/blog/queries'
import { adminPublicationsUrl, normalizePublicationCategory } from '@/features/blog/admin-publication-filters'

jest.mock('@/core/authorization/guards', () => ({
  requirePermission: jest.fn().mockResolvedValue({ id: 'super', roleId: 'super_admin' }),
}))

describe('dashboard publication category filter', () => {
  it('uses the same category and search in both the result query and total count', async () => {
    prismaMock.post.findMany.mockResolvedValueOnce([])
    prismaMock.post.count.mockResolvedValueOnce(0)
    await postQueries.getPaginatedPosts(2, 10, '  literasi  ', 'opini')
    const where = { deletedAt: null, category: { slug: 'opini', deletedAt: null }, OR: [{ title: { contains: 'literasi', mode: 'insensitive' } }] }
    expect(prismaMock.post.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 10, take: 10 }))
    expect(prismaMock.post.count).toHaveBeenCalledWith({ where })
  })

  it('keeps the search and filter when paging and rejects unknown categories', () => {
    expect(adminPublicationsUrl({ page: 3, q: 'IKMI & Cirebon', category: 'kajian' })).toBe('/admin/cms/posts?page=3&q=IKMI+%26+Cirebon&category=kajian')
    expect(adminPublicationsUrl({ page: 1, category: 'tidak-dikenal' })).toBe('/admin/cms/posts')
    expect(normalizePublicationCategory('berita')).toBe('berita')
  })
})

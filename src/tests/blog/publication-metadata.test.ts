import PublicationDetailRoute, { generateMetadata } from '@/app/(publication)/publikasi/[...segments]/page'
import { postQueries } from '@/features/blog/queries'
import { notFound } from 'next/navigation'

jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  notFound: jest.fn(() => { throw new Error('NEXT_NOT_FOUND') }),
}))

jest.mock('@/features/blog/queries', () => ({
  postQueries: {
    getPublishedPostBySlug: jest.fn(),
    getPublishedPosts: jest.fn(),
  },
}))

const publishedPostMock = jest.mocked(postQueries.getPublishedPostBySlug)
const notFoundMock = jest.mocked(notFound)

describe('Publication public metadata', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('uses SEO fields, a dedicated OG image, canonical URL, and article metadata', async () => {
    publishedPostMock.mockResolvedValueOnce({
      id: 'post-14',
      title: 'Judul Artikel Publik',
      slug: 'judul-artikel-publik',
      content: '<p>Konten publik yang aman.</p>',
      excerpt: 'Ringkasan artikel.',
      thumbnailUrl: 'https://example.test/cover.webp',
      ogImageUrl: 'https://example.test/og.webp',
      seoTitle: 'SEO Title Artikel',
      seoDescription: 'Meta description artikel.',
      seoKeywords: 'ikmi,cirebon',
      publishedAt: new Date('2026-08-12T05:00:00.000Z'),
      updatedAt: new Date('2026-08-12T06:00:00.000Z'),
      category: { name: 'Artikel', slug: 'artikel' },
      author: { name: 'Penulis IKMI', position: null },
    } as never)

    const metadata = await generateMetadata({ params: Promise.resolve({ segments: ['judul-artikel-publik'] }) })
    expect(metadata).toEqual(expect.objectContaining({
      title: 'SEO Title Artikel',
      description: 'Meta description artikel.',
      alternates: { canonical: 'https://ikmicirebon.web.id/publikasi/judul-artikel-publik' },
      openGraph: expect.objectContaining({ type: 'article', images: ['https://example.test/og.webp'] }),
      twitter: expect.objectContaining({ card: 'summary_large_image', images: ['https://example.test/og.webp'] }),
    }))
  })

  it('raises a real not-found response before streaming metadata for an unknown slug', async () => {
    publishedPostMock.mockResolvedValueOnce(null)

    await expect(generateMetadata({
      params: Promise.resolve({ segments: ['slug-tidak-dikenal'] }),
    })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFoundMock).toHaveBeenCalledTimes(1)
  })

  it('rejects a draft or unpublished article before starting the detail response', async () => {
    publishedPostMock.mockResolvedValueOnce(null)

    await expect(PublicationDetailRoute({
      params: Promise.resolve({ segments: ['artikel-draf'] }),
    })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFoundMock).toHaveBeenCalledTimes(1)
  })
})

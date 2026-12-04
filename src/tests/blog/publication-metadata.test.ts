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

  it('uses SEO fields, the article cover before a dedicated OG image, canonical URL, and article metadata', async () => {
    publishedPostMock.mockResolvedValueOnce({
      id: 'post-14',
      title: 'Judul Artikel Publik',
      slug: 'judul-artikel-publik',
      content: '<p>Konten publik yang aman.</p>',
      excerpt: 'Ringkasan artikel.',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/v123/cover.webp',
      ogImageUrl: '/images/legacy-og.webp',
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
      openGraph: expect.objectContaining({ type: 'article', images: [{ url: 'https://res.cloudinary.com/demo/image/upload/c_limit,w_1200,h_1200,f_jpg,q_auto:good/v123/cover.webp', type: 'image/jpeg', alt: 'Judul Artikel Publik' }] }),
      twitter: expect.objectContaining({ card: 'summary_large_image', images: [{ url: 'https://res.cloudinary.com/demo/image/upload/c_limit,w_1200,h_1200,f_jpg,q_auto:good/v123/cover.webp', type: 'image/jpeg', alt: 'Judul Artikel Publik' }] }),
    }))
  })

  it('uses the custom preview image only when there is no valid article cover', async () => {
    publishedPostMock.mockResolvedValueOnce({
      title: 'Artikel tanpa sampul',
      slug: 'tanpa-sampul',
      content: '<p>Uji isi.</p>',
      ogImageUrl: '/images/share-cover.jpg',
      updatedAt: new Date('2026-08-12T06:00:00.000Z'),
      author: { name: 'IKMI' },
    } as never)

    const metadata = await generateMetadata({ params: Promise.resolve({ segments: ['tanpa-sampul'] }) })
    expect(metadata.openGraph.images).toEqual([{ url: 'https://ikmicirebon.web.id/images/share-cover.jpg', alt: 'Artikel tanpa sampul' }])
  })

  it('ignores the organization logo and uses a safe image inside the article', async () => {
    publishedPostMock.mockResolvedValueOnce({
      title: 'Artikel dengan dokumentasi',
      slug: 'dokumentasi',
      ogImageUrl: 'https://res.cloudinary.com/dsgldeuuy/image/upload/v1781669232/logo_irgf7p.png',
      content: '<img src="https://unapproved.test/image.jpg" alt="Luar"><img src="/images/dokumentasi.jpg" alt="Dokumentasi artikel">',
      updatedAt: new Date('2026-08-12T06:00:00.000Z'),
      author: { name: 'IKMI' },
    } as never)

    const metadata = await generateMetadata({ params: Promise.resolve({ segments: ['dokumentasi'] }) })
    expect(metadata.openGraph.images).toEqual([{ url: 'https://ikmicirebon.web.id/images/dokumentasi.jpg', alt: 'Artikel dengan dokumentasi' }])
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

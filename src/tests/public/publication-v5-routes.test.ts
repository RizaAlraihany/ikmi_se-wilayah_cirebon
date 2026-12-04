import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { publicationPath } from '@/features/blog/publication-routes'

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), 'utf8')
}

describe('PUB-001 canonical publication routing', () => {
  it('uses a one-segment canonical URL', () => {
    expect(publicationPath('artikel-ikmi')).toBe('/publikasi/artikel-ikmi')
  })

  it('renders the canonical route and redirects legacy category URLs one-way', () => {
    const route = source('src/app/(publication)/publikasi/[...segments]/page.tsx')

    expect(route).toContain('if (segments.length === 2) return permanentRedirect(publicationPath(post.slug))')
    expect(route).toContain('return <PublicationDetail post={post} relatedPosts={relatedPosts} readCount={readCount} />')
    expect(route).toContain('<Suspense fallback={<PublicationLoading />}>')
    const routeHandler = route.slice(
      route.indexOf('export default async function PublicationDetailRoute'),
    )
    expect(routeHandler.indexOf('if (!post) notFound()')).toBeLessThan(
      routeHandler.indexOf('<Suspense fallback={<PublicationLoading />}>'),
    )
  })

  it('keeps the detail route outside public loading boundaries while reusing the same shell', () => {
    const root = resolve(process.cwd(), 'src/app/(publication)')
    const layout = source('src/app/(publication)/layout.tsx')

    expect(layout).toContain("from '@/app/(public)/_components/public-layout'")
    expect(existsSync(resolve(root, 'loading.tsx'))).toBe(false)
    expect(existsSync(resolve(root, 'publikasi/loading.tsx'))).toBe(false)
    expect(existsSync(resolve(root, 'publikasi/not-found.tsx'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'src/app/(public)/publikasi/[...segments]/page.tsx'))).toBe(false)
  })

  it('shows a publication-specific not-found page with a route back to the archive', () => {
    const notFound = source('src/app/(public)/publikasi/not-found.tsx')

    expect(notFound).toContain('Tulisan yang kamu cari tidak tersedia.')
    expect(notFound).toContain('href="/publikasi"')
    expect(notFound).toContain('as="h1"')
  })

  it('uses canonical paths from public listings, homepage, and sitemap', () => {
    expect(source('src/app/(public)/_components/blog-list.tsx')).toContain('publicationPath(featuredPost.slug)')
    expect(source('src/app/(public)/page.tsx')).toContain('publicationPath(posts[0].slug)')
    expect(source('src/app/sitemap.ts')).toContain('publicationPath(post.slug)')
  })
})

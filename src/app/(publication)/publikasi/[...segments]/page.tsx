import { Suspense } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'

import { PublicationDetail } from '@/app/(public)/publikasi/publication-detail'
import PublicationLoading from '@/app/(public)/publikasi/loading'
import { siteUrl } from '@/core/seo/site'
import { postQueries } from '@/features/blog/queries'
import { getPublicationReadCount } from '@/features/blog/publication-read-count'
import { getPublicationShareImage } from '@/features/blog/publication-share-image'
import { publicationPath } from '@/features/blog/publication-routes'
import { publicPlainText } from '@/features/public/public-text'

export const dynamic = 'force-dynamic'

type PublicationParams = { segments: string[] }
type PublishedPost = NonNullable<Awaited<ReturnType<typeof postQueries.getPublishedPostBySlug>>>

function publicationSlug(segments: string[]) {
  if (segments.length === 1) return segments[0]
  if (segments.length === 2) return segments[1]
  return null
}

async function PublishedArticleContent({ post }: { post: PublishedPost }) {
  const [latestPosts, readCount] = await Promise.all([
    postQueries.getPublishedPosts(6),
    getPublicationReadCount(post.id),
  ])
  const relatedPosts = latestPosts.filter((item) => item.id !== post.id).slice(0, 3)

  return <PublicationDetail post={post} relatedPosts={relatedPosts} readCount={readCount} />
}

export async function generateMetadata({ params }: { params: Promise<PublicationParams> }) {
  const { segments } = await params
  const slug = publicationSlug(segments)
  if (!slug) notFound()

  const post = await postQueries.getPublishedPostBySlug(slug)
  if (!post) notFound()

  const canonicalPath = publicationPath(post.slug)
  const image = getPublicationShareImage(post)
  const description = publicPlainText(post.seoDescription || post.excerpt || post.content).slice(0, 160)

  return {
    title: post.seoTitle || post.title,
    description,
    keywords: post.seoKeywords,
    openGraph: {
      title: post.seoTitle || post.title,
      description,
      url: `${siteUrl}${canonicalPath}`,
      type: 'article',
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [post.authorName || post.author.name],
      images: image ? [{ ...image, alt: post.title }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seoTitle || post.title,
      description,
      images: image ? [{ ...image, alt: post.title }] : [],
    },
    alternates: { canonical: `${siteUrl}${canonicalPath}` },
  }
}

/**
 * Keep this route outside the public loading boundary so an unpublished slug
 * can produce an actual HTTP 404 before the response starts streaming.
 */
export default async function PublicationDetailRoute({ params }: { params: Promise<PublicationParams> }) {
  const { segments } = await params
  const slug = publicationSlug(segments)
  if (!slug) notFound()

  const post = await postQueries.getPublishedPostBySlug(slug)
  if (!post) notFound()

  if (segments.length === 2) return permanentRedirect(publicationPath(post.slug))

  return (
    <Suspense fallback={<PublicationLoading />}>
      <PublishedArticleContent post={post} />
    </Suspense>
  )
}

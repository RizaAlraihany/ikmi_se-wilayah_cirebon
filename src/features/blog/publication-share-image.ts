import 'server-only'
import { IKMI_LOGO_URL } from '@/core/brand/assets'
import { siteUrl } from '@/core/seo/site'
import { sanitizeArticleHtml } from './article-html'
import { isAllowedArticleImageUrl } from './article-media-policy'

type PublicationImageInput = { thumbnailUrl?: string | null; ogImageUrl?: string | null; content: string }

function publicArticleImage(candidate?: string | null) {
  const src = candidate?.trim()
  if (!src || /[\\\u0000-\u0020]/.test(src) || !isAllowedArticleImageUrl(src)) return null
  const imageUrl = new URL(src, siteUrl)
  if (imageUrl.username || imageUrl.password) return null
  if (imageUrl.href === IKMI_LOGO_URL || /\/(?:logo_irgf7p|logo_ikmi)(?:\.[a-z0-9]+)?$/i.test(imageUrl.pathname)) return null

  // Public versioned Cloudinary uploads can use a bounded, fixed JPEG URL.
  // Don't rewrite signed paths or force a format on other providers.
  if (imageUrl.hostname === 'res.cloudinary.com') {
    const publicUpload = /^(\/[^/]+\/image\/upload\/)(v\d+\/.+)$/i.exec(imageUrl.pathname)
    if (publicUpload) {
      imageUrl.pathname = publicUpload[1] + 'c_limit,w_1200,h_1200,f_jpg,q_auto:good/' + publicUpload[2]
      return { url: imageUrl.href, type: 'image/jpeg' }
    }
  }
  return { url: imageUrl.href }
}

export function getPublicationShareImage(post: PublicationImageInput) {
  const preferred = publicArticleImage(post.thumbnailUrl) ?? publicArticleImage(post.ogImageUrl)
  if (preferred) return preferred

  const safeHtml = sanitizeArticleHtml(post.content).replace(/<!--[\s\S]*?-->/g, '')
  const tags = safeHtml.match(/<img\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    const src = /\ssrc="([^"]*)"/i.exec(tag)?.[1]?.replace(/&amp;/g, '&')
    const image = publicArticleImage(src)
    if (image) return image
  }
  return null
}

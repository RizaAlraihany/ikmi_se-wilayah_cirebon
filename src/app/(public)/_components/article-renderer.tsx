const leadingH1Pattern = /^(?:\s|<!--[\s\S]*?-->)*<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i
const firstImagePattern = /<img\b[^>]*\bsrc\s*=\s*(['"])(.*?)\1[^>]*>/i
const imageOnlyBlockPattern = /<(p|div|figure)\b[^>]*>\s*(?:<a\b[^>]*>\s*)?<img\b[^>]*>\s*(?:<\/a>\s*)?<\/\1>/i

function decodeEntities(value: string) {
  const named: Record<string, string> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: ' ',
    quot: '"',
  }

  return value
    .replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, code: string) => {
      const numeric = code.toLowerCase().startsWith('x')
        ? Number.parseInt(code.slice(1), 16)
        : Number.parseInt(code, 10)
      return Number.isInteger(numeric) && numeric >= 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : _
    })
    .replace(/&([a-z]+);?/gi, (match, name: string) => named[name.toLowerCase()] ?? match)
}

export function normalizeArticleText(value: string) {
  return decodeEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('id-ID')
}

/**
 * Removes only a first meaningful H1 when it repeats the page-owned title.
 * Later headings and every H2/H3 remain part of the stored article body.
 */
export function suppressLeadingDuplicateTitleH1(content: string, title: string) {
  const match = content.match(leadingH1Pattern)
  if (!match || normalizeArticleText(match[1]) !== normalizeArticleText(title)) {
    return content
  }

  return content.slice(match[0].length)
}

function normalizeImageReference(value: string) {
  const decoded = decodeEntities(value.trim())

  try {
    const url = new URL(decoded)
    const normalizedPath = url.pathname.replace(/\/(?:w\d+(?:-h\d+)?|s\d+)(?=\/)/gi, '/')
    return `${url.hostname.toLowerCase()}${normalizedPath}`.replace(/\/$/, '')
  } catch {
    return decoded.split(/[?#]/, 1)[0].replace(/\/(?:w\d+(?:-h\d+)?|s\d+)(?=\/)/gi, '/').replace(/\/$/, '').toLowerCase()
  }
}

function isSameImageReference(first: string, second: string) {
  return normalizeImageReference(first) === normalizeImageReference(second)
}

/**
 * Older Blogger imports predate the editor's required alt-text contract.
 * Give those legacy images a useful article-scoped description at render time;
 * preserve every non-empty description authored in the current editor.
 */
export function provideLegacyImageAltText(content: string, title: string) {
  const description = `Gambar dalam artikel: ${title.trim() || 'publikasi IKMI'}`
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  return content.replace(/<img\b[^>]*>/gi, (imageTag) => {
    const altAttribute = imageTag.match(/(\s)alt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*))/i)
    const existingAlt = altAttribute?.[2] ?? altAttribute?.[3] ?? altAttribute?.[4] ?? ''
    if (existingAlt.trim()) return imageTag

    if (altAttribute) {
      return imageTag.replace(altAttribute[0], `${altAttribute[1]}alt="${description}"`)
    }

    return imageTag.replace(/\s*\/?>$/, (closing) => ` alt="${description}"${closing}`)
  })
}

/**
 * Some old Blogger entries retain an empty image link beside a caption that
 * is only a raw source URL. Keep the citation readable without inventing an
 * inline image or exposing an empty link to keyboard and screen-reader users.
 */
export function normalizeEmptyBloggerCaptionImages(content: string) {
  return content.replace(/<table\b[^>]*>[\s\S]*?<\/table\s*>/gi, (table) => {
    const openingTag = table.match(/^<table\b([^>]*)>/i)?.[1] ?? ''
    if (!/(?:^|\s)class\s*=\s*(["'])[^"']*\btr-caption-container\b[^"']*\1/i.test(openingTag)) {
      return table
    }

    const hasEmptyImageLink = /<a\b[^>]*href\s*=\s*(["'])[^"']+\1[^>]*>\s*<\/a\s*>/i.test(table)
    const caption = table.match(/<td\b[^>]*class\s*=\s*(["'])[^"']*\btr-caption\b[^"']*\1[^>]*>([\s\S]*?)<\/td\s*>/i)
    if (!hasEmptyImageLink || !caption) return table

    const sourceText = decodeEntities(caption[2].replace(/<[^>]*>/g, ' ')).trim()
    if (!/^https?:\/\/\S+$/i.test(sourceText)) return table

    let sourceUrl: URL
    try {
      sourceUrl = new URL(sourceText)
    } catch {
      return table
    }
    if (sourceUrl.protocol !== 'http:' && sourceUrl.protocol !== 'https:') return table

    const href = sourceUrl.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    const sourceName = sourceUrl.hostname.toLocaleLowerCase('id-ID').includes('wikibooks')
      ? 'Wikibooks'
      : sourceUrl.hostname

    return `<figure class="article-figure"><figcaption class="article-figure-caption">Sumber gambar: <a href="${href}" rel="nofollow noreferrer">${sourceName}</a></figcaption></figure>`
  })
}

/**
 * Blogger stores the cover image as the first image in the article body too.
 * The detail page already renders the cover above the body, so suppress only
 * that first matching image while preserving every subsequent image.
 */
export function suppressLeadingDuplicateCoverImage(content: string, coverImageUrl?: string | null) {
  if (!coverImageUrl) return content

  const firstImage = content.match(firstImagePattern)
  if (!firstImage?.[2] || !isSameImageReference(firstImage[2], coverImageUrl)) {
    return content
  }

  const imageBlock = content.match(imageOnlyBlockPattern)
  if (imageBlock?.index !== undefined && imageBlock.index <= (firstImage.index ?? Number.POSITIVE_INFINITY)) {
    return `${content.slice(0, imageBlock.index)}${content.slice(imageBlock.index + imageBlock[0].length)}`
  }

  return content.replace(firstImagePattern, '')
}

export function ArticleRenderer({ content, title, coverImageUrl }: { content: string; title: string; coverImageUrl?: string | null }) {
  // Current CMS creation and Blogger import flows sanitize stored HTML before
  // persistence. Keep the established public trust model here rather than
  // introducing a browser-only sanitizer dependency into the server route.
  const bodyWithoutDuplicateCover = suppressLeadingDuplicateCoverImage(
    suppressLeadingDuplicateTitleH1(content, title),
    coverImageUrl,
  )
  const normalizedContent = provideLegacyImageAltText(
    normalizeEmptyBloggerCaptionImages(bodyWithoutDuplicateCover),
    title,
  )

  return (
    <div
      className="publication-article-content prose prose-sm max-w-none leading-relaxed text-text-secondary md:prose-base lg:prose-lg
        prose-headings:font-heading prose-headings:font-extrabold prose-headings:text-primary
        prose-p:my-4 prose-p:text-text-secondary prose-p:text-justify prose-a:text-accent hover:prose-a:text-primary
        prose-strong:text-primary prose-blockquote:border-l-primary prose-blockquote:bg-surface-alt prose-blockquote:text-primary
        prose-li:text-text-secondary prose-img:rounded-lg [&>*:first-child]:mt-0
        [&_.article-figure]:my-8 [&_.article-figure_img]:mx-auto [&_.article-figure_img]:w-full [&_.article-figure_img]:rounded-lg
        [&_.article-figure-caption]:mt-3 [&_.article-figure-caption]:text-center [&_.article-figure-caption]:text-sm [&_.article-figure-caption]:italic [&_.article-figure-caption]:text-muted"
      dangerouslySetInnerHTML={{ __html: normalizedContent }}
    />
  )
}

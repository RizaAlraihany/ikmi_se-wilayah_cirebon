import { publicPlainText } from '@/features/public/public-text'

const attributionStart = /^(?:oleh|penulis|writer|foto|sumber|source)\b/i

function plainExcerpt(value: string) {
  return publicPlainText(value)
    .replace(/\bhttps?:\/\/[^\s<>]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function comparisonText(value: string) {
  return plainExcerpt(value).toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function startsWithTitle(value: string, title: string) {
  const text = comparisonText(value)
  const normalizedTitle = comparisonText(title)
  return Boolean(normalizedTitle && (text === normalizedTitle || text.startsWith(`${normalizedTitle} `)))
}

function isEditorialNoise(value: string, title: string) {
  const text = publicPlainText(value).replace(/\s+/g, ' ').trim()
  return !text
    || /\bhttps?:\/\//i.test(text)
    || attributionStart.test(text)
    || startsWithTitle(text, title)
}

function truncateExcerpt(value: string) {
  return value.length > 220 ? `${value.slice(0, 217).trimEnd()}...` : value
}

/** Derives a separate teaser from the first meaningful body block in legacy article HTML. */
export function derivePublicationExcerpt(content: string, title: string) {
  const blockPattern = /<(p|div)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi
  for (const match of content.matchAll(blockPattern)) {
    const candidate = plainExcerpt(match[2] ?? '')
    if (candidate.length < 40 || isEditorialNoise(candidate, title)) continue
    return truncateExcerpt(candidate)
  }

  const fallback = plainExcerpt(content)
  return isEditorialNoise(fallback, title) ? '' : truncateExcerpt(fallback)
}

/** Keeps an editorial excerpt, replacing import-era bylines/URLs/title repeats with body text. */
export function getPublicationExcerpt(excerpt: string | null | undefined, content: string, title: string) {
  const candidate = plainExcerpt(excerpt ?? '')
  if (candidate && !isEditorialNoise(excerpt ?? '', title)) return candidate
  return derivePublicationExcerpt(content, title)
}

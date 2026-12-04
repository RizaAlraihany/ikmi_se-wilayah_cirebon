import { getCanonicalCategoryName, PUBLICATION_CATEGORY_SLUGS } from '@/features/categories/schemas'

export type PublicationCategoryFilter = (typeof PUBLICATION_CATEGORY_SLUGS)[number]

export function normalizePublicationCategory(value: string | undefined): PublicationCategoryFilter | '' {
  return value && PUBLICATION_CATEGORY_SLUGS.some((slug) => slug === value)
    ? value as PublicationCategoryFilter
    : ''
}

export function adminPublicationsUrl(options: { page?: number; q?: string; category?: string }) {
  const query = new URLSearchParams()
  if (options.page && options.page > 1) query.set('page', String(options.page))
  if (options.q) query.set('q', options.q)
  const category = normalizePublicationCategory(options.category)
  if (category) query.set('category', category)
  const params = query.toString()
  return '/admin/cms/posts' + (params ? '?' + params : '')
}

export const publicationCategoryFilters = [
  { slug: '', label: 'Semua' },
  ...PUBLICATION_CATEGORY_SLUGS.map((slug) => ({ slug, label: getCanonicalCategoryName(slug) ?? slug })),
]

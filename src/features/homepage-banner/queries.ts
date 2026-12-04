import { HomepageBannerStatus, type Prisma } from '@prisma/client'
import { requireAuth } from '@/core/authorization/guards'
import { prisma } from '@/core/database/prisma'
import { requireCmsView } from '@/features/cms/access'
import { campaignPublicationSlug, isSafeCampaignCtaUrl, isSafeCampaignImageUrl } from './domain'

async function addPublicationAvailability<T extends { phase: string; ctaUrl: string | null }>(banners: T[], now = new Date()) {
  const slugs = Array.from(new Set(banners
    .filter((banner) => banner.phase === 'AFTER')
    .map((banner) => campaignPublicationSlug(banner.ctaUrl))
    .filter((slug): slug is string => Boolean(slug))))
  const publishedSlugs = slugs.length
    ? new Set((await prisma.post.findMany({
      where: { slug: { in: slugs }, status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: now } },
      select: { slug: true },
    })).map((post) => post.slug))
    : new Set<string>()

  return banners.map((banner) => {
    const slug = campaignPublicationSlug(banner.ctaUrl)
    return {
      ...banner,
      publicationAvailable: banner.phase === 'AFTER' ? Boolean(slug && publishedSlugs.has(slug)) : null,
    }
  })
}

async function requireCampaignViewer() {
  const actor = await requireAuth()
  await requireCmsView(actor.id)
  return actor
}

export async function getCampaignPublicationOptions() {
  await requireCampaignViewer()
  const posts = await prisma.post.findMany({
    where: { status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: new Date() }, category: { slug: { equals: 'berita', mode: 'insensitive' }, deletedAt: null } },
    select: { id: true, title: true, slug: true, programId: true, agenda: { select: { programId: true, deletedAt: true } } },
    orderBy: { publishedAt: 'desc' },
  })
  return posts.map(({ agenda, ...post }) => ({ ...post, agendaProgramId: agenda && !agenda.deletedAt ? agenda.programId : null }))
}

export async function getHomepageBanners(params?: {
  status?: HomepageBannerStatus
  phase?: 'BEFORE' | 'PRA' | 'AFTER' | 'GENERAL'
  includeArchived?: boolean
}) {
  await requireCampaignViewer()
  const where: Prisma.HomepageBannerWhereInput = params?.includeArchived
    ? { OR: [{ deletedAt: null }, { status: HomepageBannerStatus.ARCHIVED }] }
    : { deletedAt: null }
  if (params?.status) where.status = params.status
  if (params?.phase) where.phase = params.phase

  const banners = await prisma.homepageBanner.findMany({
    where,
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    include: { program: { select: { id: true, name: true, campaignEnabled: true, visibility: true } } },
  })
  return addPublicationAvailability(banners)
}

export async function getHomepageBannerById(id: string) {
  await requireCampaignViewer()
  const banner = await prisma.homepageBanner.findFirst({
    where: { id, deletedAt: null },
    include: { program: { select: { id: true, name: true, campaignEnabled: true, visibility: true } } },
  })
  return banner ? (await addPublicationAvailability([banner]))[0] : null
}

export async function getCampaignProgramOptions() {
  await requireCampaignViewer()
  return prisma.program.findMany({
    where: {
      deletedAt: null,
      campaignEnabled: true,
      visibility: 'PUBLIC',
    },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

export const publicHomepageBannerSelect = {
  id: true,
  phase: true,
  headline: true,
  supportingText: true,
  desktopImage: true,
  mobileImage: true,
  ctaLabel: true,
  ctaUrl: true,
  priority: true,
  program: { select: { name: true, slug: true } },
} satisfies Prisma.HomepageBannerSelect

export function activePublicBannerWhere(now: Date): Prisma.HomepageBannerWhereInput {
  return {
    deletedAt: null,
    desktopImage: { not: null },
    AND: [
      {
        OR: [
          {
            status: HomepageBannerStatus.PUBLISHED,
            AND: [
              { OR: [{ startAt: null }, { startAt: { lte: now } }] },
              { OR: [{ endAt: null }, { endAt: { gt: now } }] },
            ],
          },
          {
            status: HomepageBannerStatus.SCHEDULED,
            startAt: { not: null, lte: now },
            OR: [{ endAt: null }, { endAt: { gt: now } }],
          },
        ],
      },
    ],
  }
}

export async function getActivePublicBanners(now = new Date()) {
  const banners = await prisma.homepageBanner.findMany({
    where: activePublicBannerWhere(now),
    select: publicHomepageBannerSelect,
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
  })

  // Legacy rows may predate schema validation; omit unsafe images instead of crashing Next Image.
  const safeImages = banners
    .filter((banner) => isSafeCampaignImageUrl(banner.desktopImage))
    .map((banner) => {
      const safeCta = Boolean(banner.ctaLabel) && isSafeCampaignCtaUrl(banner.ctaUrl)
      return {
        ...banner,
        // A dedicated mobile asset is optional. The public card applies its
        // responsive cover crop to the desktop source when none is available.
        mobileImage: isSafeCampaignImageUrl(banner.mobileImage) ? banner.mobileImage : banner.desktopImage,
        ctaLabel: safeCta ? banner.ctaLabel : null,
        ctaUrl: safeCta ? banner.ctaUrl : null,
      }
    })

  // The homepage has one featured banner slot. All eligible phases compete in
  // the same priority order; stale AFTER targets are excluded before selection.
  const afterSlugs = Array.from(new Set(safeImages
    .filter((banner) => banner.phase === 'AFTER')
    .map((banner) => campaignPublicationSlug(banner.ctaUrl))
    .filter((slug): slug is string => Boolean(slug))))
  const publishedAfterSlugs = afterSlugs.length
    ? new Set((await prisma.post.findMany({
      where: { slug: { in: afterSlugs }, status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: now } },
      select: { slug: true },
    })).map((post) => post.slug))
    : new Set<string>()
  const winner = safeImages.find((banner) => {
    if (banner.phase !== 'AFTER') return true
    if (!banner.ctaLabel) return false
    const slug = campaignPublicationSlug(banner.ctaUrl)
    return Boolean(slug && publishedAfterSlugs.has(slug))
  })
  return winner ? [winner] : []
}

export async function getActivePublicBanner(now = new Date()) {
  return (await getActivePublicBanners(now))[0] ?? null
}

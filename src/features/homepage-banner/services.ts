import { prisma } from '@/core/database/prisma'
import { NotFoundError, ValidationError } from '@/core/errors/custom-errors'
import { requireCmsUpdate } from '@/features/cms/access'
import { CAMPAIGN_NEWS_CTA, campaignPublicationSlug, deriveCampaignState, isSafeCampaignImageUrl } from './domain'
import { homepageBannerSchema, type HomepageBannerInput } from './schema'

async function validateProgram(programId: string | null | undefined) {
  if (!programId) return null
  const program = await prisma.program.findUnique({
    where: { id: programId },
    select: { id: true },
  })
  if (!program) {
    throw new ValidationError('Program terkait tidak ditemukan.')
  }
  return program
}

function storageData(data: HomepageBannerInput) {
  return {
    internalTitle: data.internalTitle,
    phase: data.phase,
    headline: data.headline,
    supportingText: data.supportingText || null,
    desktopImage: data.desktopImage,
    mobileImage: data.mobileImage || null,
    ctaLabel: data.ctaLabel || null,
    ctaUrl: data.ctaUrl || null,
    status: data.status,
    priority: data.priority,
    startAt: data.startAt || null,
    endAt: data.endAt || null,
    programId: data.programId || null,
  }
}

async function validatePublication(data: Pick<HomepageBannerInput, 'phase' | 'status' | 'ctaUrl'>) {
  if (data.phase !== 'AFTER') return
  const slug = campaignPublicationSlug(data.ctaUrl)
  if (!slug) {
    if (data.status === 'PUBLISHED' || data.status === 'SCHEDULED') {
      throw new ValidationError('Banner berita acara yang ditayangkan wajib menautkan publikasi yang sudah terbit.')
    }
    if (data.ctaUrl) throw new ValidationError('Banner berita acara harus menautkan publikasi yang sudah terbit.')
    return
  }
  if (!await prisma.post.findFirst({
    where: { slug, status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: new Date() }, category: { slug: { equals: 'berita', mode: 'insensitive' }, deletedAt: null } },
    select: { id: true },
  })) throw new ValidationError('Banner setelah kegiatan harus menautkan publikasi yang sudah terbit.')
}

export const homepageBannerService = {
  async create(input: unknown, actorId: string) {
    const actor = await requireCmsUpdate(actorId)
    const data = homepageBannerSchema.parse(input)
    await validateProgram(data.programId)
    await validatePublication(data)
    if (data.phase === 'AFTER') throw new ValidationError('Buka banner Sedang Berjalan untuk menandai acara selesai.')
    const stored = storageData(data)

    return prisma.$transaction(async (tx) => {
      const banner = await tx.homepageBanner.create({ data: { ...stored, createdById: actor.id } })
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          entity: 'HomepageBanner',
          entityId: banner.id,
          userId: actor.id,
          newData: JSON.stringify(stored),
        },
      })
      return banner
    })
  },

  async update(id: string, input: unknown, actorId: string) {
    const actor = await requireCmsUpdate(actorId)
    const data = homepageBannerSchema.parse(input)
    const current = await prisma.homepageBanner.findFirst({ where: { id, deletedAt: null } })
    if (!current) throw new NotFoundError('Banner campaign tidak ditemukan.')
    const finished = data.phase === 'AFTER'
    if (finished && current.phase !== 'PRA' && current.phase !== 'AFTER') {
      throw new ValidationError('Tandai Selesai dari banner Sedang Berjalan agar gambar acara tetap sama.')
    }
    const next = finished ? {
      ...data,
      programId: current.programId,
      internalTitle: current.internalTitle,
      headline: current.headline,
      supportingText: current.supportingText,
      desktopImage: current.desktopImage ?? '',
      mobileImage: current.mobileImage,
      ctaLabel: data.ctaUrl ? CAMPAIGN_NEWS_CTA : null,
    } : data
    const normalized = finished ? homepageBannerSchema.parse(next) : next
    await validateProgram(normalized.programId)
    await validatePublication(normalized)
    const stored = storageData(normalized)

    return prisma.$transaction(async (tx) => {
      const banner = await tx.homepageBanner.update({ where: { id }, data: stored })
      await tx.auditLog.create({
        data: {
          action: data.status === 'PUBLISHED' && current.status !== 'PUBLISHED' ? 'PUBLISH' : 'UPDATE',
          entity: 'HomepageBanner',
          entityId: id,
          userId: actor.id,
          oldData: JSON.stringify(current),
          newData: JSON.stringify(stored),
        },
      })
      return banner
    })
  },

  async finish(id: string, slug: string | null, endAt: Date | null, actorId: string) {
    const actor = await requireCmsUpdate(actorId)
    const current = await prisma.homepageBanner.findFirst({ where: { id, deletedAt: null } })
    if (!current) throw new NotFoundError('Banner campaign tidak ditemukan.')
    const now = new Date()
    const state = deriveCampaignState(current, now)
    if (current.phase !== 'PRA' || (state !== 'ACTIVE' && state !== 'EXPIRED')) {
      throw new ValidationError('Hanya banner Sedang Berjalan yang aktif atau sudah habis jadwalnya yang bisa ditandai Selesai.')
    }
    const nextEnd = endAt || current.endAt
    if (nextEnd && nextEnd <= now) throw new ValidationError('Isi jadwal tayang yang baru. Tutup dan buka kembali modal jika jadwal baru saja berakhir.')
    if (!isSafeCampaignImageUrl(current.desktopImage)) throw new ValidationError('Banner harus punya gambar desktop. Perbaiki dari formulir banner.')
    const ctaUrl = slug ? '/publikasi/' + slug : null
    await validatePublication({ phase: 'AFTER', status: 'PUBLISHED', ctaUrl })
    const changes = { phase: 'AFTER' as const, status: 'PUBLISHED' as const, ctaLabel: CAMPAIGN_NEWS_CTA, ctaUrl, endAt: nextEnd }
    await prisma.$transaction(async (tx) => {
      const result = await tx.homepageBanner.updateMany({
        where: { id, deletedAt: null, phase: 'PRA', updatedAt: current.updatedAt },
        data: changes,
      })
      if (result.count !== 1) throw new ValidationError('Banner sudah berubah. Muat ulang daftar sebelum mencoba lagi.')
      await tx.auditLog.create({
        data: { action: 'UPDATE', entity: 'HomepageBanner', entityId: id, userId: actor.id,
          oldData: JSON.stringify(current), newData: JSON.stringify(changes) },
      })
    })
  },

  async archive(id: string, actorId: string) {
    const actor = await requireCmsUpdate(actorId)
    const current = await prisma.homepageBanner.findFirst({ where: { id, deletedAt: null } })
    if (!current) throw new NotFoundError('Banner campaign tidak ditemukan.')

    await prisma.$transaction(async (tx) => {
      await tx.homepageBanner.update({ where: { id }, data: { status: 'ARCHIVED', deletedAt: new Date() } })
      await tx.auditLog.create({
        data: {
          action: 'ARCHIVE',
          entity: 'HomepageBanner',
          entityId: id,
          userId: actor.id,
          oldData: JSON.stringify(current),
        },
      })
    })
  },
}

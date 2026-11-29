import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ForbiddenError, UnauthorizedError, ValidationError } from '@/core/errors/custom-errors'
import { BannerForm } from '@/app/(dashboard)/admin/campaign/_components/banner-form'
import { requireAuth } from '@/core/authorization/guards'
import { requireCmsUpdate, requireCmsView } from '@/features/cms/access'
import {
  archiveHomepageBanner,
  createHomepageBanner,
  updateHomepageBanner,
} from '@/features/homepage-banner/actions'
import {
  deriveCampaignState,
  formatJakartaCampaignDatetime,
  parseJakartaCampaignDatetime,
} from '@/features/homepage-banner/domain'
import {
  activePublicBannerWhere,
  getActivePublicBanners,
  getCampaignProgramOptions,
  getHomepageBanners,
  publicHomepageBannerSelect,
} from '@/features/homepage-banner/queries'
import { homepageBannerSchema } from '@/features/homepage-banner/schema'
import { homepageBannerService } from '@/features/homepage-banner/services'
import { prismaMock } from '../prisma-mock'

jest.mock('@/core/authorization/guards', () => ({ requireAuth: jest.fn() }))
jest.mock('@/features/cms/access', () => ({
  requireCmsUpdate: jest.fn(),
  requireCmsView: jest.fn(),
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn(), back: jest.fn() }) }))

const requireAuthMock = jest.mocked(requireAuth)
const requireCmsUpdateMock = jest.mocked(requireCmsUpdate)
const requireCmsViewMock = jest.mocked(requireCmsView)
const actor = {
  id: 'admin-komdigi-1',
  roleId: 'admin_komdigi',
  departmentId: null,
  positionId: null,
}
const validInput = {
  programId: null,
  internalTitle: 'Campaign Agustus',
  phase: 'GENERAL',
  headline: 'Bersama bergerak untuk Indramayu',
  supportingText: 'Informasi campaign resmi IKMI Cirebon.',
  desktopImage: 'https://res.cloudinary.com/demo/image/upload/banner-desktop.webp',
  mobileImage: 'https://res.cloudinary.com/demo/image/upload/banner-mobile.webp',
  ctaLabel: 'Lihat kegiatan',
  ctaUrl: '/kegiatan',
  startAt: new Date('2026-08-12T02:00:00.000Z'),
  endAt: new Date('2026-08-20T10:00:00.000Z'),
  priority: 10,
  status: 'SCHEDULED',
}

describe('Homepage Campaign lifecycle and security', () => {
  beforeEach(() => {
    requireAuthMock.mockResolvedValue(actor as never)
    requireCmsUpdateMock.mockResolvedValue(actor as never)
    requireCmsViewMock.mockResolvedValue(actor as never)
  })

  it('derives scheduled, active, expired, and paused states without cron mutation', () => {
    const now = new Date('2026-08-12T03:00:00.000Z')
    expect(deriveCampaignState({ status: 'SCHEDULED', startAt: new Date('2026-08-13T00:00:00.000Z'), endAt: null }, now)).toBe('SCHEDULED')
    expect(deriveCampaignState({ status: 'SCHEDULED', startAt: new Date('2026-08-12T02:00:00.000Z'), endAt: null }, now)).toBe('ACTIVE')
    expect(deriveCampaignState({ status: 'PUBLISHED', startAt: null, endAt: new Date('2026-08-12T02:59:00.000Z') }, now)).toBe('EXPIRED')
    expect(deriveCampaignState({ status: 'PAUSED', startAt: null, endAt: null }, now)).toBe('PAUSED')
  })

  it('round-trips datetime-local values in Asia/Jakarta', () => {
    const parsed = parseJakartaCampaignDatetime('2026-08-12T09:30')
    expect(parsed).toEqual(new Date('2026-08-12T02:30:00.000Z'))
    expect(formatJakartaCampaignDatetime(parsed)).toBe('2026-08-12T09:30')
    expect(() => parseJakartaCampaignDatetime('2026-02-30T09:00')).toThrow(ValidationError)
  })

  it('clears only an auto-generated Program CTA when Program is deselected', async () => {
    const user = userEvent.setup()
    render(createElement(BannerForm, { programs: [{ id: 'program-1', name: 'Program Satu' }], publications: [] }))
    const program = screen.getByLabelText('Program terkait')
    const label = screen.getByLabelText('Label CTA')
    const url = screen.getByLabelText('URL CTA')

    await user.selectOptions(program, 'program-1')
    expect(label).toHaveValue('Lihat Kegiatan')
    expect(url).toHaveValue('/kegiatan')
    await user.selectOptions(program, '')
    expect(label).toHaveValue('')
    expect(url).toHaveValue('')

    await user.type(label, 'CTA manual')
    await user.type(url, '/manual')
    await user.selectOptions(program, 'program-1')
    await user.selectOptions(program, '')
    expect(label).toHaveValue('CTA manual')
    expect(url).toHaveValue('/manual')
  })

  it('labels the desktop image crop fallback and keeps the mobile image optional', () => {
    render(createElement(BannerForm, { programs: [], publications: [] }))
    expect(screen.getByLabelText('Gambar mobile (opsional)')).not.toBeRequired()
    expect(screen.getByText(/Jika kosong, gambar desktop akan dipakai dengan crop responsif/)).toBeInTheDocument()
  })

  it('requires paired CTA fields, valid schedule order, and safe images', () => {
    expect(homepageBannerSchema.safeParse({ ...validInput, ctaUrl: null }).success).toBe(false)
    expect(homepageBannerSchema.safeParse({ ...validInput, endAt: validInput.startAt }).success).toBe(false)
    expect(homepageBannerSchema.safeParse({ ...validInput, desktopImage: 'https://example.test/banner.webp' }).success).toBe(false)
    expect(homepageBannerSchema.safeParse(validInput).success).toBe(true)
    expect(homepageBannerSchema.safeParse({ ...validInput, mobileImage: null }).success).toBe(true)
    expect(homepageBannerSchema.safeParse({ ...validInput, mobileImage: '' }).success).toBe(false)
    expect(homepageBannerSchema.safeParse({ ...validInput, ctaUrl: 'https://example.test/' }).success).toBe(false)
    expect(homepageBannerSchema.safeParse({ ...validInput, ctaUrl: '/not-a-public-route' }).success).toBe(false)
  })

  it('supports every approved phase and the paused state', () => {
    for (const phase of ['BEFORE', 'PRA', 'AFTER', 'GENERAL']) {
      expect(homepageBannerSchema.safeParse({ ...validInput, phase }).success).toBe(true)
    }
    expect(homepageBannerSchema.safeParse({ ...validInput, status: 'PAUSED' }).success).toBe(true)
  })

  it('authorizes before parsing or looking up a mutation target', async () => {
    requireCmsUpdateMock.mockRejectedValueOnce(new ForbiddenError())
    await expect(homepageBannerService.update('missing', {}, actor.id)).rejects.toBeInstanceOf(ForbiddenError)
    expect(prismaMock.homepageBanner.findFirst).not.toHaveBeenCalled()
  })

  it('accepts any existing linked Program without inheriting its campaign lifecycle', async () => {
    prismaMock.program.findUnique.mockResolvedValueOnce({ id: 'program-disabled' } as never)
    prismaMock.homepageBanner.create.mockResolvedValueOnce({ id: 'banner-1' } as never)
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'audit-1' } as never)
    prismaMock.$transaction.mockImplementation((async (callback: unknown) => {
      if (typeof callback !== 'function') throw new Error('Expected interactive transaction')
      return callback(prismaMock)
    }) as never)

    await expect(homepageBannerService.create({ ...validInput, programId: 'program-disabled' }, actor.id)).resolves.toEqual(expect.objectContaining({ id: 'banner-1' }))
    expect(prismaMock.program.findUnique).toHaveBeenCalledWith({ where: { id: 'program-disabled' }, select: { id: true } })
  })

  it('creates a banner and its audit record in one transaction', async () => {
    prismaMock.homepageBanner.create.mockResolvedValueOnce({ id: 'banner-1' } as never)
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'audit-1' } as never)
    prismaMock.$transaction.mockImplementation((async (callback: unknown) => {
      if (typeof callback !== 'function') throw new Error('Expected interactive transaction')
      return callback(prismaMock)
    }) as never)

    await expect(homepageBannerService.create(validInput, actor.id)).resolves.toEqual(expect.objectContaining({ id: 'banner-1' }))
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'CREATE', entity: 'HomepageBanner', userId: actor.id }),
    }))
  })

  it('requires a currently published article before publishing an AFTER banner', async () => {
    prismaMock.post.findFirst.mockResolvedValueOnce(null as never)
    await expect(homepageBannerService.create({
      ...validInput,
      phase: 'AFTER',
      ctaLabel: 'Baca berita acara',
      ctaUrl: '/publikasi/berita-acara',
      status: 'PUBLISHED',
    }, actor.id)).rejects.toThrow('sudah terbit')
    expect(prismaMock.homepageBanner.create).not.toHaveBeenCalled()
  })

  it('updates an existing banner and audits the first publication', async () => {
    prismaMock.homepageBanner.findFirst.mockResolvedValueOnce({ id: 'banner-1', status: 'DRAFT', deletedAt: null } as never)
    prismaMock.homepageBanner.update.mockResolvedValueOnce({ id: 'banner-1', status: 'PUBLISHED' } as never)
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'audit-publish' } as never)
    prismaMock.$transaction.mockImplementation((async (callback: unknown) => {
      if (typeof callback !== 'function') throw new Error('Expected interactive transaction')
      return callback(prismaMock)
    }) as never)

    await homepageBannerService.update('banner-1', { ...validInput, status: 'PUBLISHED' }, actor.id)

    expect(prismaMock.homepageBanner.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'banner-1' } }))
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'PUBLISH', entity: 'HomepageBanner', entityId: 'banner-1' }),
    }))
  })

  it('soft-archives a banner and records the action', async () => {
    prismaMock.homepageBanner.findFirst.mockResolvedValueOnce({ id: 'banner-1', status: 'PUBLISHED' } as never)
    prismaMock.homepageBanner.update.mockResolvedValueOnce({ id: 'banner-1' } as never)
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'audit-archive' } as never)
    prismaMock.$transaction.mockImplementation((async (callback: unknown) => {
      if (typeof callback !== 'function') throw new Error('Expected interactive transaction')
      return callback(prismaMock)
    }) as never)

    await homepageBannerService.archive('banner-1', actor.id)
    expect(prismaMock.homepageBanner.update).toHaveBeenCalledWith({
      where: { id: 'banner-1' },
      data: { status: 'ARCHIVED', deletedAt: expect.any(Date) },
    })
    expect(prismaMock.homepageBanner.delete).not.toHaveBeenCalled()
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'ARCHIVE' }) }))
  })

  it('guards admin reads before database access', async () => {
    requireAuthMock.mockRejectedValueOnce(new ForbiddenError())
    await expect(getHomepageBanners()).rejects.toBeInstanceOf(ForbiddenError)
    expect(requireCmsViewMock).not.toHaveBeenCalled()
    expect(prismaMock.homepageBanner.findMany).not.toHaveBeenCalled()
  })

  it('only offers public campaign-enabled Programs in the form', async () => {
    prismaMock.program.findMany.mockResolvedValueOnce([])
    await getCampaignProgramOptions()
    expect(prismaMock.program.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, campaignEnabled: true, visibility: 'PUBLIC' },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  })

  it('uses an explicit public DTO, schedule window, priority, and safe CTA fallback', async () => {
    const now = new Date('2026-08-12T03:00:00.000Z')
    prismaMock.homepageBanner.findMany.mockResolvedValueOnce([{
      id: 'banner-public',
      phase: 'GENERAL',
      headline: 'Campaign publik',
      supportingText: null,
      desktopImage: validInput.desktopImage,
      mobileImage: null,
      ctaLabel: 'Buka',
      ctaUrl: 'javascript:alert(1)',
      priority: 5,
      program: null,
    }] as never)

    const result = await getActivePublicBanners(now)
    expect(prismaMock.homepageBanner.findMany).toHaveBeenCalledWith({
      where: activePublicBannerWhere(now),
      select: publicHomepageBannerSelect,
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    })
    expect(JSON.stringify(publicHomepageBannerSelect)).not.toMatch(/internalTitle|createdBy|deletedAt/i)
    expect(result[0]).toEqual(expect.objectContaining({
      phase: 'GENERAL',
      desktopImage: validInput.desktopImage,
      mobileImage: validInput.desktopImage,
      ctaLabel: null,
      ctaUrl: null,
    }))
    expect(JSON.stringify(activePublicBannerWhere(now))).not.toMatch(/program|campaignEnabled|visibility/)
    expect(JSON.stringify(activePublicBannerWhere(now))).not.toContain('PAUSED')
  })

  it('hides an AFTER banner when its publication is no longer publicly available', async () => {
    prismaMock.homepageBanner.findMany.mockResolvedValueOnce([{
      id: 'banner-after',
      phase: 'AFTER',
      headline: 'Berita acara',
      supportingText: null,
      desktopImage: validInput.desktopImage,
      mobileImage: validInput.mobileImage,
      ctaLabel: 'Baca berita acara',
      ctaUrl: '/publikasi/berita-acara',
      priority: 5,
      program: null,
    }] as never)
    prismaMock.post.findMany.mockResolvedValueOnce([] as never)

    await expect(getActivePublicBanners(new Date('2026-08-12T03:00:00.000Z'))).resolves.toEqual([])
    expect(prismaMock.post.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ slug: { in: ['berita-acara'] }, status: 'PUBLISHED', deletedAt: null }),
      select: { slug: true },
    }))
  })

  it('selects only the highest-priority eligible phase for the single homepage banner slot', async () => {
    prismaMock.homepageBanner.findMany.mockResolvedValueOnce([
      {
        id: 'banner-after', phase: 'AFTER', headline: 'Berita acara', supportingText: null,
        desktopImage: validInput.desktopImage, mobileImage: validInput.mobileImage,
        ctaLabel: 'Baca berita acara', ctaUrl: '/publikasi/berita-acara', priority: 20, program: null,
      },
      {
        id: 'banner-pra', phase: 'PRA', headline: 'Campaign berjalan', supportingText: null,
        desktopImage: validInput.desktopImage, mobileImage: validInput.mobileImage,
        ctaLabel: 'Lihat kegiatan', ctaUrl: '/kegiatan', priority: 10, program: null,
      },
    ] as never)
    prismaMock.post.findMany.mockResolvedValueOnce([{ slug: 'berita-acara' }] as never)

    await expect(getActivePublicBanners(new Date('2026-08-12T03:00:00.000Z'))).resolves.toEqual([
      expect.objectContaining({ id: 'banner-after' }),
    ])
  })

  it('marks an AFTER banner for dashboard repair when its publication is unavailable', async () => {
    prismaMock.homepageBanner.findMany.mockResolvedValueOnce([{
      id: 'banner-after', phase: 'AFTER', ctaUrl: '/publikasi/berita-acara', program: null,
    }] as never)
    prismaMock.post.findMany.mockResolvedValueOnce([] as never)

    await expect(getHomepageBanners()).resolves.toEqual([
      expect.objectContaining({ id: 'banner-after', publicationAvailable: false }),
    ])
  })

  it.each([
    ['super_admin', { id: 'super-admin-1', roleId: 'super_admin' }],
    ['admin_komdigi', { id: 'admin-komdigi-1', roleId: 'admin_komdigi' }],
  ] as const)('%s can invoke every homepage banner mutation with a valid session', async (_role, currentActor) => {
    requireAuthMock.mockResolvedValue(currentActor as never)
    const createSpy = jest.spyOn(homepageBannerService, 'create').mockResolvedValue({ id: 'banner-created' } as never)
    const updateSpy = jest.spyOn(homepageBannerService, 'update').mockResolvedValue({ id: 'banner-updated' } as never)
    const archiveSpy = jest.spyOn(homepageBannerService, 'archive').mockResolvedValue(undefined)

    try {
      const formData = new FormData()
      await expect(createHomepageBanner(formData)).resolves.toEqual({ success: true, data: { id: 'banner-created' } })
      await expect(updateHomepageBanner('banner-1', formData)).resolves.toEqual({ success: true, data: { id: 'banner-updated' } })
      await expect(archiveHomepageBanner('banner-1')).resolves.toEqual({ success: true })
      expect(createSpy).toHaveBeenCalledWith(expect.anything(), currentActor.id)
      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ mobileImage: null }), currentActor.id)
      expect(updateSpy).toHaveBeenCalledWith('banner-1', expect.anything(), currentActor.id)
      expect(archiveSpy).toHaveBeenCalledWith('banner-1', currentActor.id)
    } finally {
      createSpy.mockRestore()
      updateSpy.mockRestore()
      archiveSpy.mockRestore()
    }
  })

  it('denies every homepage banner mutation to admin_organization', async () => {
    const organizationActor = { id: 'admin-organization-1', roleId: 'admin_organization' }
    requireAuthMock.mockResolvedValue(organizationActor as never)
    requireCmsUpdateMock.mockRejectedValue(new ForbiddenError())
    const formData = new FormData()

    await expect(createHomepageBanner(formData)).resolves.toEqual({ success: false, error: 'Forbidden Access' })
    await expect(updateHomepageBanner('banner-1', formData)).resolves.toEqual({ success: false, error: 'Forbidden Access' })
    await expect(archiveHomepageBanner('banner-1')).resolves.toEqual({ success: false, error: 'Forbidden Access' })
    expect(prismaMock.homepageBanner.create).not.toHaveBeenCalled()
    expect(prismaMock.homepageBanner.update).not.toHaveBeenCalled()
  })

  it.each([
    ['unauthenticated', new UnauthorizedError('Anda harus masuk terlebih dahulu.')],
    ['stale sessionVersion', new UnauthorizedError('Sesi sudah tidak berlaku.')],
  ])('rejects every homepage banner mutation for %s auth context', async (_context, authError) => {
    requireAuthMock.mockRejectedValue(authError)
    const formData = new FormData()

    await expect(createHomepageBanner(formData)).resolves.toEqual({ success: false, error: authError.message })
    await expect(updateHomepageBanner('banner-1', formData)).resolves.toEqual({ success: false, error: authError.message })
    await expect(archiveHomepageBanner('banner-1')).resolves.toEqual({ success: false, error: authError.message })
    expect(requireCmsUpdateMock).not.toHaveBeenCalled()
    expect(prismaMock.homepageBanner.create).not.toHaveBeenCalled()
    expect(prismaMock.homepageBanner.update).not.toHaveBeenCalled()
  })

  it.each([
    ['inactive user', 'Pengguna tidak aktif.'],
    ['deleted user', 'Pengguna tidak ditemukan.'],
    ['missing user', 'Pengguna tidak ditemukan.'],
  ])('rejects banner creation for %s auth context', async (_context, message) => {
    requireAuthMock.mockRejectedValue(new UnauthorizedError(message))

    await expect(createHomepageBanner(new FormData())).resolves.toEqual({ success: false, error: message })
    expect(requireCmsUpdateMock).not.toHaveBeenCalled()
    expect(prismaMock.homepageBanner.create).not.toHaveBeenCalled()
  })
})

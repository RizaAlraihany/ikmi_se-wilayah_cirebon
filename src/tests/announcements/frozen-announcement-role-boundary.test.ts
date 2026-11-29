import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { prisma } from '@/core/database/prisma'
import { waService } from '@/core/notifications/wa-service'
import { announcementRepository } from '@/features/announcements/repository'
import { announcementService } from '@/features/announcements/services'
import { createAnnouncementAction, publishAnnouncementAction } from '@/features/announcements/actions'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))
jest.mock('@/core/database/prisma', () => ({
  prisma: {
    user: { findMany: jest.fn() },
    auditLog: { create: jest.fn() },
  },
}))
jest.mock('@/core/notifications/wa-service', () => ({
  waService: { sendBulk: jest.fn() },
}))
jest.mock('@/features/announcements/repository', () => ({
  announcementRepository: {
    create: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    markWaBlasted: jest.fn(),
  },
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

describe('frozen announcement role boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdmin).mockRejectedValue(new Error('Forbidden'))
    jest.mocked(requireSuperAdminForUser).mockRejectedValue(new Error('Forbidden'))
  })

  it('rejects direct service mutations and blast before database or WhatsApp access', async () => {
    const createInput = { title: 'Info', content: 'Konten pengumuman' }

    await expect(announcementService.createAnnouncement(createInput, 'organization-user', true)).rejects.toThrow('Forbidden')
    await expect(announcementService.publishAnnouncement('announcement-1', 'organization-user')).rejects.toThrow('Forbidden')
    await expect(announcementService.deleteAnnouncement('announcement-1', 'organization-user')).rejects.toThrow('Forbidden')
    await expect(announcementService.blastWA('announcement-1', 'Info', 'Konten', 'organization-user')).rejects.toThrow('Forbidden')

    expect(announcementRepository.create).not.toHaveBeenCalled()
    expect(announcementRepository.findById).not.toHaveBeenCalled()
    expect(announcementRepository.softDelete).not.toHaveBeenCalled()
    expect(prisma.user.findMany).not.toHaveBeenCalled()
    expect(waService.sendBulk).not.toHaveBeenCalled()
  })

  it('rejects action calls before invoking the announcement service', async () => {
    const createSpy = jest.spyOn(announcementService, 'createAnnouncement')
    const publishSpy = jest.spyOn(announcementService, 'publishAnnouncement')

    await createAnnouncementAction({ title: 'Info', content: 'Konten pengumuman' }, true)
    await publishAnnouncementAction('announcement-1')

    expect(requireSuperAdmin).toHaveBeenCalledTimes(2)
    expect(createSpy).not.toHaveBeenCalled()
    expect(publishSpy).not.toHaveBeenCalled()
  })
})

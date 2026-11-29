import { RegStatus } from '@prisma/client'
import { registrationQueries } from '@/features/registration/queries'
import { requireRegistrationReviewAccess } from '@/features/registration/access'
import { prismaMock } from '../prisma-mock'
import { canSeeDashboardOverviewKpi } from '@/core/authorization/dashboard-overview'

jest.mock('@/features/registration/access', () => ({
  requireRegistrationReviewAccess: jest.fn(),
}))

describe('dashboard registration metrics', () => {
  beforeEach(() => {
    jest.mocked(requireRegistrationReviewAccess).mockResolvedValue({
      id: 'admin-1',
      roleId: 'admin_organization',
      departmentId: null,
      positionId: null,
    })
    prismaMock.registration.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(3)
  })

  it('separates new, active, and archived records without overlap', async () => {
    await expect(registrationQueries.getDashboardMetrics()).resolves.toEqual({
      newCount: 2,
      activeCount: 5,
      archivedCount: 3,
    })

    expect(prismaMock.registration.count).toHaveBeenNthCalledWith(1, {
      where: { deletedAt: null, status: RegStatus.NEW },
    })
    expect(prismaMock.registration.count).toHaveBeenNthCalledWith(2, {
      where: { deletedAt: null, status: { not: RegStatus.NEW } },
    })
    expect(prismaMock.registration.count).toHaveBeenNthCalledWith(3, {
      where: { deletedAt: { not: null } },
    })
  })

  it('keeps the homepage banner KPI in the Komdigi workspace', () => {
    expect(canSeeDashboardOverviewKpi('banners', 'super_admin')).toBe(true)
    expect(canSeeDashboardOverviewKpi('banners', 'admin_komdigi')).toBe(true)
    expect(canSeeDashboardOverviewKpi('banners', 'admin_organization')).toBe(false)
  })
})

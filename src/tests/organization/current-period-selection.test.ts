import { requireAuth } from '@/core/authorization/guards'
import { can } from '@/core/authorization/rbac'
import { requireOrganizationAccess } from '@/features/organization/access'
import { currentActivePeriodOrder } from '@/features/organization/period-selection'
import { organizationQueries } from '@/features/organization/queries'
import { agendaQueries } from '@/features/agendas/queries'
import { programQueries } from '@/features/programs/queries'
import { prismaMock } from '../prisma-mock'

jest.mock('@/core/authorization/guards', () => ({ requireAuth: jest.fn() }))
jest.mock('@/core/authorization/rbac', () => ({ can: jest.fn() }))
jest.mock('@/features/organization/access', () => ({ requireOrganizationAccess: jest.fn() }))

const activePeriodOrder = [
  { startDate: 'desc' },
  { updatedAt: 'desc' },
  { id: 'desc' },
]

const superAdmin = { id: 'super-admin', roleId: 'super_admin', departmentId: null, positionId: null }

describe('shared current-period selection', () => {
  beforeEach(() => {
    jest.mocked(requireAuth).mockResolvedValue(superAdmin as never)
    jest.mocked(requireOrganizationAccess).mockResolvedValue(superAdmin as never)
    jest.mocked(can).mockResolvedValue(true)
  })

  it('uses the established deterministic tie-break order', () => {
    expect(currentActivePeriodOrder()).toEqual(activePeriodOrder)
  })

  it('uses the same active-period order on Organization settings and overview', async () => {
    prismaMock.period.findFirst.mockResolvedValueOnce(null)
    await organizationQueries.getPeriodSettings()
    expect(prismaMock.period.findFirst).toHaveBeenCalledWith({
      where: { status: 'ACTIVE', deletedAt: null },
      orderBy: activePeriodOrder,
    })

    prismaMock.period.findMany.mockResolvedValueOnce([] as never)
    prismaMock.department.findMany.mockResolvedValueOnce([] as never)
    prismaMock.member.findMany.mockResolvedValueOnce([] as never)
    prismaMock.webConfig.findMany.mockResolvedValueOnce([] as never)
    await organizationQueries.getOverview()
    expect(prismaMock.period.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null },
      orderBy: [{ status: 'asc' }, ...activePeriodOrder],
    })
  })

  it('uses the same order for Agenda and Program active-period workspaces', async () => {
    const orderedPeriods = [
      { id: 'period-newest', name: 'Earlier label', status: 'ACTIVE' },
      { id: 'period-older', name: 'Later label', status: 'ACTIVE' },
    ]
    prismaMock.period.findMany.mockResolvedValueOnce(orderedPeriods as never)
    prismaMock.agenda.findMany.mockResolvedValueOnce([] as never)
    await expect(agendaQueries.getAgendaWorkspace()).resolves.toMatchObject({ activePeriodId: 'period-newest' })
    expect(prismaMock.period.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null },
      select: { id: true, name: true, status: true },
      orderBy: [{ status: 'asc' }, ...activePeriodOrder],
    })

    prismaMock.period.findMany.mockResolvedValueOnce(orderedPeriods as never)
    prismaMock.program.findMany.mockResolvedValueOnce([] as never)
    await expect(programQueries.getProgramWorkspace()).resolves.toMatchObject({ activePeriodId: 'period-newest' })
    expect(prismaMock.period.findMany).toHaveBeenLastCalledWith({
      where: { deletedAt: null },
      select: { id: true, name: true, status: true },
      orderBy: [{ status: 'asc' }, ...activePeriodOrder],
    })
  })

  it('uses the same order for Agenda and Program form period options', async () => {
    prismaMock.department.findMany.mockResolvedValueOnce([] as never)
    prismaMock.period.findMany.mockResolvedValueOnce([] as never)
    prismaMock.member.findMany.mockResolvedValueOnce([] as never)
    prismaMock.program.findMany.mockResolvedValueOnce([] as never)
    await agendaQueries.getFormOptions()
    expect(prismaMock.period.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, status: 'ACTIVE' },
      select: { id: true, name: true, status: true },
      orderBy: activePeriodOrder,
    })

    prismaMock.department.findMany.mockResolvedValueOnce([] as never)
    prismaMock.period.findMany.mockResolvedValueOnce([] as never)
    prismaMock.member.findMany.mockResolvedValueOnce([] as never)
    prismaMock.program.findMany.mockResolvedValueOnce([] as never)
    await programQueries.getProgramFormOptions()
    expect(prismaMock.period.findMany).toHaveBeenLastCalledWith({
      where: { deletedAt: null, status: 'ACTIVE' },
      select: { id: true, name: true, status: true },
      orderBy: activePeriodOrder,
    })
  })
})

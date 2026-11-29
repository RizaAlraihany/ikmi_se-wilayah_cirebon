import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { eventBus } from '@/core/events/event-bus'
import { prismaMock } from '@/tests/prisma-mock'
import { reportQueries } from '../queries'
import { reportService } from '../services'
import { rejectReportAction, submitReportAction, verifyReportAction } from '../actions'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))

jest.mock('../queries', () => ({
  reportQueries: {
    getReportById: jest.fn(),
  },
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

describe('report service authorization', () => {
  const actor = {
    id: 'super-admin-1',
    roleId: 'super_admin',
    departmentId: null,
    positionId: null,
  }

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdminForUser).mockResolvedValue(actor)
  })

  it('checks the Super Admin role at the LPJ service boundary', async () => {
    prismaMock.report.create.mockResolvedValue({ id: 'report-1' } as never)
    prismaMock.auditLog.create.mockResolvedValue({} as never)

    await reportService.submitReport(
      {
        title: 'LPJ Kegiatan',
        documentUrl: 'https://example.com/lpj.pdf',
      },
      'caller-1',
    )

    expect(requireSuperAdminForUser).toHaveBeenCalledWith('caller-1')
    expect(prismaMock.report.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ submittedBy: actor.id }),
    }))
    expect(eventBus.emit).toHaveBeenCalledWith('lpj.submitted', { id: 'report-1' })
  })

  it('requires the Super Admin role for approval and rejection', async () => {
    jest.mocked(reportQueries.getReportById).mockResolvedValue({
      id: 'report-1',
      status: 'SUBMITTED',
    } as never)
    prismaMock.report.update.mockResolvedValue({ id: 'report-1', status: 'VERIFIED' } as never)
    prismaMock.auditLog.create.mockResolvedValue({} as never)

    await reportService.verifyReport('report-1', 'caller-1')

    expect(requireSuperAdminForUser).toHaveBeenCalledWith('caller-1')
    expect(prismaMock.report.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ verifiedBy: actor.id }),
    }))

    jest.clearAllMocks()
    jest.mocked(requireSuperAdminForUser).mockResolvedValue(actor)
    jest.mocked(reportQueries.getReportById).mockResolvedValue({
      id: 'report-1',
      status: 'SUBMITTED',
    } as never)
    prismaMock.report.update.mockResolvedValue({ id: 'report-1', status: 'REJECTED' } as never)
    prismaMock.auditLog.create.mockResolvedValue({} as never)

    await reportService.rejectReport('report-1', 'caller-1')

    expect(requireSuperAdminForUser).toHaveBeenCalledWith('caller-1')
  })

  it('denies direct non-Super-Admin service calls before loading or changing reports', async () => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdminForUser).mockRejectedValue(new Error('Forbidden'))

    await expect(reportService.submitReport({ title: 'LPJ', documentUrl: 'https://example.test/lpj.pdf' }, 'organization-user')).rejects.toThrow('Forbidden')
    await expect(reportService.verifyReport('report-1', 'organization-user')).rejects.toThrow('Forbidden')
    await expect(reportService.rejectReport('report-1', 'organization-user')).rejects.toThrow('Forbidden')

    expect(reportQueries.getReportById).not.toHaveBeenCalled()
    expect(prismaMock.report.create).not.toHaveBeenCalled()
    expect(prismaMock.report.update).not.toHaveBeenCalled()
  })

  it('rejects direct actions before invoking the report service', async () => {
    jest.mocked(requireSuperAdmin).mockRejectedValue(new Error('Forbidden'))
    const submitSpy = jest.spyOn(reportService, 'submitReport')
    const verifySpy = jest.spyOn(reportService, 'verifyReport')
    const rejectSpy = jest.spyOn(reportService, 'rejectReport')
    const logSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await submitReportAction(new FormData())
    await verifyReportAction('report-1')
    await rejectReportAction('report-1')

    expect(requireSuperAdmin).toHaveBeenCalledTimes(3)
    expect(submitSpy).not.toHaveBeenCalled()
    expect(verifySpy).not.toHaveBeenCalled()
    expect(rejectSpy).not.toHaveBeenCalled()
    logSpy.mockRestore()
  })
})

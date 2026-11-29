import { financeService } from '../services'
import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { prisma } from '@/core/database/prisma'
import { financeRepository } from '../repository'
import { createTransactionAction, deleteTransactionAction } from '../actions'

jest.mock('@/core/database/prisma', () => ({
  prisma: {
    auditLog: { create: jest.fn() },
  },
}))

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))

jest.mock('../repository', () => ({
  financeRepository: {
    create: jest.fn(),
    findById: jest.fn(),
    softDelete: jest.fn(),
    getSummary: jest.fn(),
  },
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

describe('Finance Service', () => {
  const permittedUser = { id: 'user-1', roleId: 'super_admin', departmentId: null, positionId: null }
  const input = {
    type: 'EXPENSE' as const,
    amount: 150000,
    description: 'Konsumsi rapat',
    category: 'Operasional',
    date: new Date('2026-08-08T00:00:00.000Z'),
    proofUrl: '',
  }

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdminForUser).mockResolvedValue(permittedUser)
  })

  it('creates a validated transaction after checking permission and writes an audit entry', async () => {
    jest.mocked(financeRepository.create).mockResolvedValue({
      id: 'transaction-1',
      type: 'EXPENSE',
      amount: 150000,
    } as never)
    jest.mocked(prisma.auditLog.create).mockResolvedValue({} as never)

    const result = await financeService.createTransaction(input, 'user-1')

    expect(requireSuperAdminForUser).toHaveBeenCalledWith('user-1')
    expect(financeRepository.create).toHaveBeenCalledWith(expect.objectContaining({
      createdBy: 'user-1',
      proofUrl: null,
      proofPublicId: null,
    }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'CREATE',
        entity: 'FinanceTransaction',
        entityId: 'transaction-1',
        userId: 'user-1',
      }),
    }))
    expect(result.id).toBe('transaction-1')
  })

  it('refuses to delete a transaction that cannot be found', async () => {
    jest.mocked(financeRepository.findById).mockResolvedValue(null)

    await expect(financeService.deleteTransaction('missing', 'user-1')).rejects.toThrow('Transaksi tidak ditemukan.')
    expect(financeRepository.softDelete).not.toHaveBeenCalled()
  })

  it('denies non-Super-Admin service calls before reading or writing transactions', async () => {
    jest.mocked(requireSuperAdminForUser).mockRejectedValue(new Error('Forbidden'))

    await expect(financeService.createTransaction(input, 'organization-user')).rejects.toThrow('Forbidden')
    await expect(financeService.deleteTransaction('transaction-1', 'organization-user')).rejects.toThrow('Forbidden')

    expect(financeRepository.create).not.toHaveBeenCalled()
    expect(financeRepository.findById).not.toHaveBeenCalled()
    expect(financeRepository.softDelete).not.toHaveBeenCalled()
  })

  it('rejects direct actions before invoking finance services', async () => {
    jest.mocked(requireSuperAdmin).mockRejectedValue(new Error('Forbidden'))
    const createSpy = jest.spyOn(financeService, 'createTransaction')
    const deleteSpy = jest.spyOn(financeService, 'deleteTransaction')
    const logSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await createTransactionAction(input)
    await deleteTransactionAction('transaction-1')

    expect(requireSuperAdmin).toHaveBeenCalledTimes(2)
    expect(createSpy).not.toHaveBeenCalled()
    expect(deleteSpy).not.toHaveBeenCalled()
    logSpy.mockRestore()
  })
})

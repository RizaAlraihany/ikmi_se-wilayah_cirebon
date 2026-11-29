import bcrypt from 'bcryptjs'
import { requireSuperAdminForUser } from '@/core/authorization/guards'
import { userRepository } from '@/features/users/repository'
import { userService } from '@/features/users/services'
import { prismaMock } from '../prisma-mock'

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { genSalt: jest.fn(), hash: jest.fn() },
}))

jest.mock('@/core/authorization/guards', () => ({ requireSuperAdminForUser: jest.fn() }))
jest.mock('@/features/users/repository', () => ({
  userRepository: { findActive: jest.fn(), findByEmail: jest.fn() },
}))

const requireSuperAdminMock = jest.mocked(requireSuperAdminForUser)
const findActiveMock = jest.mocked(userRepository.findActive)
const genSaltMock = jest.mocked(bcrypt.genSalt)
const hashMock = jest.mocked(bcrypt.hash)

describe('Super Admin password reset', () => {
  beforeEach(() => {
    requireSuperAdminMock.mockResolvedValue({
      id: 'super-1', roleId: 'super_admin', departmentId: null, positionId: null,
    })
    findActiveMock.mockResolvedValue([{
      id: 'user-1', name: 'Org Admin', email: 'org@example.test', roleId: 'admin_organization',
      departmentId: 'org-unit', isActive: true, deletedAt: null,
    }] as never)
    genSaltMock.mockResolvedValue('test-salt' as never)
    hashMock.mockResolvedValue('hashed-new-password' as never)
  })

  it('hashes the new password, revokes existing sessions, and audits no secret', async () => {
    prismaMock.user.update.mockResolvedValueOnce({
      id: 'user-1', name: 'Org Admin', email: 'org@example.test', roleId: 'admin_organization',
      departmentId: 'org-unit', isActive: true,
    } as never)
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'audit-1' } as never)
    prismaMock.$transaction.mockImplementation((async (callback: unknown) => {
      if (typeof callback !== 'function') throw new Error('Expected interactive transaction')
      return callback(prismaMock)
    }) as never)

    await userService.updateUser({ id: 'user-1', password: 'new-safe-password' }, 'super-1')

    expect(genSaltMock).toHaveBeenCalledWith(10)
    expect(hashMock).toHaveBeenCalledWith('new-safe-password', 'test-salt')
    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-1' },
      data: expect.objectContaining({ passwordHash: 'hashed-new-password', sessionVersion: { increment: 1 } }),
    }))
    const auditCall = prismaMock.auditLog.create.mock.calls[0]?.[0]
    expect(auditCall?.data.newData).toContain('passwordChanged')
    expect(auditCall?.data.newData).not.toContain('new-safe-password')
    expect(auditCall?.data.newData).not.toContain('hashed-new-password')
  })

  it('requires Super Admin authorization before reading the target account', async () => {
    requireSuperAdminMock.mockRejectedValueOnce(new Error('Forbidden'))

    await expect(userService.updateUser({ id: 'user-1', password: 'new-safe-password' }, 'org-1')).rejects.toThrow('Forbidden')
    expect(findActiveMock).not.toHaveBeenCalled()
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })
})

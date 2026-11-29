import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { requireContentPlanActor } from '@/features/content-plan/access'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))

describe('frozen Content Plan authorization', () => {
  it('requires Super Admin for dashboard and direct service access', async () => {
    const superAdmin = { id: 'super-admin-1', roleId: 'super_admin' }
    jest.mocked(requireSuperAdmin).mockResolvedValue(superAdmin as never)
    jest.mocked(requireSuperAdminForUser).mockResolvedValue(superAdmin as never)

    await expect(requireContentPlanActor()).resolves.toEqual(superAdmin)
    await expect(requireContentPlanActor('komdigi-user')).resolves.toEqual(superAdmin)

    expect(requireSuperAdmin).toHaveBeenCalledTimes(1)
    expect(requireSuperAdminForUser).toHaveBeenCalledWith('komdigi-user')
  })

  it('propagates direct role denial before callers can reach the frozen module', async () => {
    jest.mocked(requireSuperAdminForUser).mockRejectedValueOnce(new Error('Forbidden'))

    await expect(requireContentPlanActor('komdigi-user')).rejects.toThrow('Forbidden')
  })
})

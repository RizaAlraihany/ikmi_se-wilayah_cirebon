import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { lpjTokenRepository } from '@/features/lpj-token/repository'
import { generateLpjTokenAction } from '@/features/lpj-token/actions'
import { lpjTokenService } from '@/features/lpj-token/services'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))
jest.mock('@/features/lpj-token/repository', () => ({
  lpjTokenRepository: { generate: jest.fn() },
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

describe('frozen LPJ token role boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdmin).mockRejectedValue(new Error('Forbidden'))
    jest.mocked(requireSuperAdminForUser).mockRejectedValue(new Error('Forbidden'))
  })

  it('rejects direct service calls before token creation', async () => {
    await expect(lpjTokenService.generateToken({
      activityName: 'Kegiatan', expiredAt: new Date(),
    }, 'organization-user')).rejects.toThrow('Forbidden')

    expect(lpjTokenRepository.generate).not.toHaveBeenCalled()
  })

  it('rejects direct server actions before calling the service', async () => {
    const serviceSpy = jest.spyOn(lpjTokenService, 'generateToken')
    const logSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await generateLpjTokenAction({ activityName: 'Kegiatan', expiredAt: new Date() })

    expect(requireSuperAdmin).toHaveBeenCalledTimes(1)
    expect(serviceSpy).not.toHaveBeenCalled()
    logSpy.mockRestore()
  })
})

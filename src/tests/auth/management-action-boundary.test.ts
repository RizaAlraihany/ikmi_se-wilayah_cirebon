import { requireOrganizationAccess } from '@/features/organization/access'
import { prismaMock } from '../prisma-mock'
import { TextEncoder as NodeTextEncoder, TextDecoder as NodeTextDecoder } from 'node:util'

jest.mock('@/features/organization/access', () => ({
  requireOrganizationAccess: jest.fn(),
}))

const requireOrganizationAccessMock = jest.mocked(requireOrganizationAccess)
let updatePengurusAction: typeof import('@/features/management/actions').updatePengurusAction
let deletePengurusAction: typeof import('@/features/management/actions').deletePengurusAction

describe('organization management account boundary', () => {
  beforeAll(async () => {
    Object.assign(globalThis, {
      TextEncoder: NodeTextEncoder,
      TextDecoder: NodeTextDecoder,
      Request: class Request {},
      Response: class Response {},
      Headers: class Headers {},
    })
    ;({ updatePengurusAction, deletePengurusAction } = await import('@/features/management/actions'))
  })

  beforeEach(() => {
    jest.clearAllMocks()
    requireOrganizationAccessMock.mockResolvedValue({
      id: 'org-1', roleId: 'admin_organization', departmentId: null, positionId: null,
    })
  })

  it('does not let an organization admin update a dashboard account', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'komdigi-1', roleId: 'admin_komdigi' } as never)

    await expect(updatePengurusAction('komdigi-1', { name: 'Changed Name' })).resolves.toEqual({
      error: 'Akun dashboard hanya dapat dikelola oleh Super Admin.',
    })
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })

  it('does not let an organization admin deactivate a dashboard account', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'super-1', roleId: 'super_admin', deletedAt: null,
    } as never)

    await expect(deletePengurusAction('super-1')).resolves.toEqual({
      error: 'Akun dashboard hanya dapat dikelola oleh Super Admin.',
    })
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })

  it('does not reach user records when the organization role guard rejects a stale Komdigi grant', async () => {
    const { ForbiddenError } = await import('@/core/errors/custom-errors')
    requireOrganizationAccessMock.mockRejectedValueOnce(new ForbiddenError())

    await expect(updatePengurusAction('member-1', { name: 'Changed Name' })).resolves.toHaveProperty('error')

    expect(prismaMock.user.findUnique).not.toHaveBeenCalled()
    expect(prismaMock.user.update).not.toHaveBeenCalled()
    expect(requireOrganizationAccessMock).toHaveBeenCalledWith('user.update')
  })
})

import { requirePermission, requirePermissionForUser, requireRoleForUser } from '@/core/authorization/guards'
import { requireOrganizationAccess, requireOrganizationAccessForUser } from '@/features/organization/access'

jest.mock('@/core/authorization/guards', () => ({
  requirePermission: jest.fn(),
  requirePermissionForUser: jest.fn(),
  requireRoleForUser: jest.fn(),
}))

const requirePermissionMock = jest.mocked(requirePermission)
const requirePermissionForUserMock = jest.mocked(requirePermissionForUser)
const requireRoleForUserMock = jest.mocked(requireRoleForUser)
const organizationAdmin = {
  id: 'org-1',
  roleId: 'admin_organization',
  departmentId: 'unit-1',
  positionId: null,
}

describe('organization access role boundary', () => {
  beforeEach(() => jest.clearAllMocks())

  it('requires both the requested permission and organization role for a session action', async () => {
    requirePermissionMock.mockResolvedValueOnce(organizationAdmin)

    await expect(requireOrganizationAccess('announcement.manage')).resolves.toEqual(organizationAdmin)
    expect(requirePermissionMock).toHaveBeenCalledWith('announcement.manage')
  })

  it('rejects Admin Komdigi even when a stale permission still grants access', async () => {
    requirePermissionMock.mockResolvedValueOnce({ ...organizationAdmin, roleId: 'admin_komdigi' })

    await expect(requireOrganizationAccess('finance.create')).rejects.toThrow('Pengelolaan organisasi hanya tersedia')
  })

  it('rechecks permission and role from the current database user for service actions', async () => {
    requirePermissionForUserMock.mockResolvedValueOnce(organizationAdmin)
    requireRoleForUserMock.mockResolvedValueOnce(organizationAdmin)

    await expect(requireOrganizationAccessForUser('org-1', 'letter.create')).resolves.toEqual(organizationAdmin)
    expect(requirePermissionForUserMock).toHaveBeenCalledWith('org-1', 'letter.create')
    expect(requireRoleForUserMock).toHaveBeenCalledWith(organizationAdmin, ['super_admin', 'admin_organization'])
  })
})

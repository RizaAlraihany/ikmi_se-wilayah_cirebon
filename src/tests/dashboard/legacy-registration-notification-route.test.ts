jest.mock('next/navigation', () => ({ redirect: jest.fn() }))

import { redirect } from 'next/navigation'
import LegacyMembershipRegistrationsPage from '@/app/(dashboard)/dashboard/admin/membership/registrations/page'

describe('legacy registration notification route', () => {
  const mockRedirect = jest.mocked(redirect)
  beforeEach(() => mockRedirect.mockClear())

  it('forwards old notification links into the permission-guarded canonical registration page', () => {
    LegacyMembershipRegistrationsPage()
    expect(mockRedirect).toHaveBeenCalledWith('/admin/organization/registrations')
  })
})

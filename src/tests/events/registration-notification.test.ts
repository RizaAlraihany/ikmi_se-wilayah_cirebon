jest.mock('@/features/notifications/services', () => ({
  notificationService: { createBulkNotifications: jest.fn().mockResolvedValue({ count: 1 }) },
}))

import { eventBus } from '@/core/events/event-bus'
import { registerEventHandlers } from '@/core/events/handlers'
import { notificationService } from '@/features/notifications/services'
import { prismaMock } from '../prisma-mock'

describe('registration review notifications', () => {
  beforeEach(() => {
    jest.mocked(eventBus.on).mockClear()
    jest.mocked(notificationService.createBulkNotifications).mockClear()
    prismaMock.user.findMany.mockReset()
    prismaMock.auditLog.create.mockReset()
  })

  it('routes notifications to authorized reviewers and uses the canonical dashboard route', async () => {
    prismaMock.user.findMany.mockResolvedValue([{ id: 'organization-admin' }, { id: 'super-admin' }] as never)
    registerEventHandlers()

    const handler = jest.mocked(eventBus.on).mock.calls.find(([event]) => event === 'registration.created')?.[1]
    expect(handler).toBeDefined()
    await (handler as (payload: { registrationId: string }) => Promise<void>)({ registrationId: 'registration-1' })

    expect(prismaMock.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        roleId: { in: ['super_admin', 'admin_organization'] },
        OR: [
          { roleId: 'super_admin' },
          { role: { permissions: { some: { permissionId: 'registration.review' } } } },
        ],
      }),
    }))
    expect(notificationService.createBulkNotifications).toHaveBeenCalledWith(expect.objectContaining({
      userIds: ['organization-admin', 'super-admin'],
      actionUrl: '/admin/organization/registrations',
    }))
  })
})

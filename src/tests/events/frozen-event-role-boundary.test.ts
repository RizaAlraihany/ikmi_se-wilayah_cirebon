import { ForbiddenError } from '@/core/errors/custom-errors'
import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { eventQueries } from '@/features/events/queries'
import { eventService } from '@/features/events/services'
import { createEventAction, deleteEventAction, updateEventAction } from '@/features/events/actions'
import { prismaMock } from '../prisma-mock'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))
jest.mock('@/features/events/queries', () => ({
  eventQueries: { getEventById: jest.fn(), getEvents: jest.fn() },
}))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

const requireSuperAdminMock = jest.mocked(requireSuperAdmin)
const requireSuperAdminForUserMock = jest.mocked(requireSuperAdminForUser)
const getEventByIdMock = jest.mocked(eventQueries.getEventById)

describe('frozen legacy Event mutation boundary', () => {
  beforeEach(() => jest.clearAllMocks())

  it('blocks direct service writes before reading legacy records', async () => {
    requireSuperAdminForUserMock.mockRejectedValue(new ForbiddenError())

    await expect(eventService.createEvent({} as never, 'organization-admin')).rejects.toBeInstanceOf(ForbiddenError)
    await expect(eventService.updateEvent('event-1', {} as never, 'organization-admin')).rejects.toBeInstanceOf(ForbiddenError)
    await expect(eventService.deleteEvent('event-1', 'organization-admin')).rejects.toBeInstanceOf(ForbiddenError)

    expect(requireSuperAdminForUserMock).toHaveBeenCalledTimes(3)
    expect(prismaMock.program.findUnique).not.toHaveBeenCalled()
    expect(getEventByIdMock).not.toHaveBeenCalled()
    expect(prismaMock.event.create).not.toHaveBeenCalled()
    expect(prismaMock.event.update).not.toHaveBeenCalled()
  })

  it('blocks direct server-action calls before invoking retained Event services', async () => {
    requireSuperAdminMock.mockRejectedValue(new ForbiddenError('Super Admin only'))
    const createEventSpy = jest.spyOn(eventService, 'createEvent')
    const updateEventSpy = jest.spyOn(eventService, 'updateEvent')
    const deleteEventSpy = jest.spyOn(eventService, 'deleteEvent')

    await expect(createEventAction({} as never)).resolves.toMatchObject({ error: 'Super Admin only' })
    await expect(updateEventAction('event-1', {} as never)).resolves.toMatchObject({ error: 'Super Admin only' })
    await expect(deleteEventAction('event-1')).resolves.toMatchObject({ error: 'Super Admin only' })

    expect(createEventSpy).not.toHaveBeenCalled()
    expect(updateEventSpy).not.toHaveBeenCalled()
    expect(deleteEventSpy).not.toHaveBeenCalled()
  })
})

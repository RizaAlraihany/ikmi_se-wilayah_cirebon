import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'
import { prisma } from '@/core/database/prisma'
import { letterService } from '@/features/letters/services'
import { createLetterAction, deleteLetterAction } from '@/features/letters/actions'

jest.mock('@/core/authorization/guards', () => ({
  requireSuperAdmin: jest.fn(),
  requireSuperAdminForUser: jest.fn(),
}))
jest.mock('@/core/database/prisma', () => ({
  prisma: {
    $transaction: jest.fn(),
    letter: { findUnique: jest.fn() },
  },
}))
jest.mock('@/features/letters/repository', () => ({ letterRepository: { create: jest.fn() } }))
jest.mock('@/features/letters/queries', () => ({ letterQueries: { getLatestLetterNumber: jest.fn() } }))
jest.mock('@/core/events', () => ({ eventBus: { emit: jest.fn() } }))
jest.mock('@/core/storage/storage-service', () => ({
  cloudinaryFolders: { letters: 'letters' },
  storageService: { uploadPrivateDocument: jest.fn(), deleteFile: jest.fn() },
}))
jest.mock('@/core/storage/file-validator', () => ({ validateDocumentSignature: jest.fn() }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

describe('frozen letter role boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(requireSuperAdmin).mockRejectedValue(new Error('Forbidden'))
    jest.mocked(requireSuperAdminForUser).mockRejectedValue(new Error('Forbidden'))
  })

  it('rejects direct create, update, and delete service calls before database access', async () => {
    const actor = { id: 'organization-user', roleId: 'admin_organization', departmentId: null, positionId: null }

    await expect(letterService.createLetter({
      type: 'IN', subject: 'Surat', date: new Date(), fileUrl: 'https://example.test/surat.pdf',
    }, actor)).rejects.toThrow('Forbidden')
    await expect(letterService.updateLetter('letter-1', { subject: 'Update' }, actor)).rejects.toThrow('Forbidden')
    await expect(letterService.deleteLetter('letter-1', actor)).rejects.toThrow('Forbidden')

    expect(prisma.letter.findUnique).not.toHaveBeenCalled()
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('rejects direct server actions before invoking the letter service', async () => {
    const createSpy = jest.spyOn(letterService, 'createLetter')
    const deleteSpy = jest.spyOn(letterService, 'deleteLetter')
    const logSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await createLetterAction(new FormData())
    await deleteLetterAction('letter-1')

    expect(requireSuperAdmin).toHaveBeenCalledTimes(2)
    expect(createSpy).not.toHaveBeenCalled()
    expect(deleteSpy).not.toHaveBeenCalled()
    logSpy.mockRestore()
  })
})

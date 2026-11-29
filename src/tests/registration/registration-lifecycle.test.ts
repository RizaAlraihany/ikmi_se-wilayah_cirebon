import { registrationService } from '@/features/registration/services'
import { registrationCreateSchema } from '@/features/registration/schemas'
import { isRegistrationReference, registrationSubmitRateLimit } from '@/features/registration/domain'
import { requirePermissionForUser } from '@/core/authorization/guards'
import { prismaMock } from '../prisma-mock'

jest.mock('@/core/authorization/guards', () => ({ requirePermissionForUser: jest.fn() }))

const applicant = { id: 'dev-reg', fullName: 'Development Applicant', registrationNumber: 'REG-2026-0001', semester: '3', status: 'PASSED', deletedAt: null }

beforeEach(() => {
  jest.mocked(requirePermissionForUser).mockResolvedValue({ id: 'dev-admin', roleId: 'admin_organization', departmentId: 'dev-unit', positionId: null })
  prismaMock.$transaction.mockImplementation((async (callback: unknown) => (callback as (tx: typeof prismaMock) => unknown)(prismaMock)) as never)
})

it('serializes reviews before reading status and treats duplicate acceptance as idempotent', async () => {
  prismaMock.registration.findFirst.mockResolvedValue({ ...applicant, status: 'ACTIVE_MEMBER' } as never)
  await expect(registrationService.updateStatus(applicant.id, 'ACTIVE_MEMBER', 'dev-admin')).resolves.toMatchObject({ status: 'ACTIVE_MEMBER' })
  expect(prismaMock.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(prismaMock.registration.findFirst.mock.invocationCallOrder[0])
  expect(prismaMock.registration.update).not.toHaveBeenCalled()
  expect(prismaMock.member.upsert).not.toHaveBeenCalled()
})

it.each(['INACTIVE', 'ALUMNI'] as const)('synchronizes membership on %s', async (status) => {
  prismaMock.registration.findFirst.mockResolvedValue({ ...applicant, status: 'ACTIVE_MEMBER' } as never)
  prismaMock.registration.update.mockResolvedValue({ ...applicant, status } as never)
  await registrationService.updateStatus(applicant.id, status, 'dev-admin')
  expect(prismaMock.member.updateMany).toHaveBeenCalledWith({ where: { registrationId: applicant.id, deletedAt: null }, data: { membershipStatus: status } })
})

it('rejects skipped review transitions before persistence', async () => {
  prismaMock.registration.findFirst.mockResolvedValue({ ...applicant, status: 'NEW' } as never)
  await expect(registrationService.updateStatus(applicant.id, 'ACTIVE_MEMBER', 'dev-admin')).rejects.toThrow('Transisi')
  expect(prismaMock.member.upsert).not.toHaveBeenCalled()
  expect(prismaMock.registration.update).not.toHaveBeenCalled()
})

it('denies Komdigi even when legacy review permission is granted', async () => {
  jest.mocked(requirePermissionForUser).mockResolvedValue({ id: 'dev-komdigi', roleId: 'admin_komdigi', departmentId: null, positionId: null })
  await expect(registrationService.updateStatus(applicant.id, 'ACTIVE_MEMBER', 'dev-komdigi')).rejects.toThrow('Admin Organisasi')
  expect(prismaMock.$transaction).not.toHaveBeenCalled()
})

it('archives reviewed registrations without deleting membership and records a PII-free audit event', async () => {
  const archivedAt = new Date('2026-09-25T12:00:00.000Z')
  jest.useFakeTimers().setSystemTime(archivedAt)
  prismaMock.registration.findFirst.mockResolvedValue({ ...applicant, status: 'PASSED' } as never)
  prismaMock.registration.update.mockResolvedValue({ ...applicant, deletedAt: archivedAt } as never)

  await expect(registrationService.archive(applicant.id, 'dev-admin')).resolves.toMatchObject({ deletedAt: archivedAt })
  expect(prismaMock.registration.update).toHaveBeenCalledWith({ where: { id: applicant.id }, data: { deletedAt: archivedAt, updatedBy: 'dev-admin' } })
  expect(prismaMock.member.deleteMany).not.toHaveBeenCalled()
  expect(prismaMock.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ entity: 'Registration', entityId: applicant.id, oldData: JSON.stringify({ status: 'PASSED', archived: false }), newData: JSON.stringify({ status: 'PASSED', archived: true }) }) })
  jest.useRealTimers()
})

it('does not archive new registrations before review', async () => {
  prismaMock.registration.findFirst.mockResolvedValue({ ...applicant, status: 'NEW' } as never)
  await expect(registrationService.archive(applicant.id, 'dev-admin')).rejects.toThrow('harus ditinjau')
  expect(prismaMock.registration.update).not.toHaveBeenCalled()
  expect(prismaMock.auditLog.create).not.toHaveBeenCalled()
})

it('denies Komdigi archive requests even with the legacy review permission', async () => {
  jest.mocked(requirePermissionForUser).mockResolvedValue({ id: 'dev-komdigi', roleId: 'admin_komdigi', departmentId: null, positionId: null })
  await expect(registrationService.archive(applicant.id, 'dev-komdigi')).rejects.toThrow('Admin Organisasi')
  expect(prismaMock.$transaction).not.toHaveBeenCalled()
})

it('continues registration numbering beyond four digits', async () => {
  prismaMock.registration.findUnique.mockResolvedValue(null as never)
  prismaMock.registration.findMany.mockResolvedValue([{ registrationNumber: 'REG-2026-9999' }, { registrationNumber: 'REG-2026-10000' }] as never)
  prismaMock.registration.create.mockResolvedValue({ ...applicant } as never)
  await registrationService.submitRegistration({ fullName: 'Development Applicant' } as never, '00000000-0000-4000-8000-000000000001')
  expect(prismaMock.registration.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ registrationNumber: expect.stringMatching(/-10001$/) }) }))
  expect(isRegistrationReference('REG-2026-10001')).toBe(true)
})

it('bounds public PII input and rejects non-phone text', () => {
  const data = { fullName: 'Development Applicant', email: 'dev@example.test', campus: 'Test Campus', major: 'Test Study', semester: '3', entryYear: 2026, district: 'Jatibarang', village: 'Jatibarang Baru', address: 'Development address only', whatsapp: '081234567890', reasons: 'Development registration validation', consent: true }
  expect(registrationCreateSchema.safeParse(data).success).toBe(true)
  expect(registrationCreateSchema.safeParse({ ...data, village: 'Haurkolot' }).success).toBe(false)
  expect(registrationCreateSchema.safeParse({ ...data, district: 'Bukan Kecamatan' }).success).toBe(false)
  expect(registrationCreateSchema.safeParse({ ...data, whatsapp: 'abcdefghijk' }).success).toBe(false)
  expect(registrationCreateSchema.safeParse({ ...data, reasons: 'x'.repeat(2001) }).success).toBe(false)
})

it('defaults registration submissions to five per hour and allows bounded server configuration', () => {
  expect(registrationSubmitRateLimit('')).toBe(5)
  expect(registrationSubmitRateLimit('9')).toBe(9)
  expect(() => registrationSubmitRateLimit('0')).toThrow('1-1000')
  expect(() => registrationSubmitRateLimit('1.5')).toThrow('1-1000')
})

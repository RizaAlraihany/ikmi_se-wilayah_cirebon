import { createHash } from 'node:crypto'
import { RegistrationCreateInput } from './schemas'
import { RegStatus } from '@prisma/client'
import { prisma } from '@/core/database/prisma'
import { ForbiddenError, NotFoundError, ValidationError } from '@/core/errors/custom-errors'
import { eventBus } from '@/core/events'
import { waService } from '@/core/notifications/wa-service'
import { requirePermissionForUser } from '@/core/authorization/guards'
import { isOrganizationAdminRole, isSuperAdminRole } from '@/core/auth/roles'
import { canTransitionRegistration } from './domain'
import { logRequestError } from '@/core/monitoring/request-error'

type TxClient = Omit<typeof prisma, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>

export const registrationService = {
  async findRegistrationBySubmitToken(submitToken: string) {
    const submitTokenHash = createHash('sha256').update(submitToken).digest('hex')
    return prisma.registration.findUnique({ where: { submitTokenHash }, select: { registrationNumber: true } })
  },

  /** Public registration never creates a dashboard account. */
  async submitRegistration(data: RegistrationCreateInput, submitToken: string) {
    const submitTokenHash = createHash('sha256').update(submitToken).digest('hex')
    const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date())
    const prefix = `REG-${year}-`
    const { registration, created } = await prisma.$transaction(async (tx: TxClient) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`registration-token:${submitTokenHash}`}))`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`
      const existing = await tx.registration.findUnique({ where: { submitTokenHash } })
      if (existing) return { registration: existing, created: false }
      const numbers = await tx.registration.findMany({ where: { registrationNumber: { startsWith: prefix } }, select: { registrationNumber: true } })
      const previous = numbers.reduce((max, row) => {
        const value = Number(row.registrationNumber?.slice(prefix.length))
        return Number.isSafeInteger(value) ? Math.max(max, value) : max
      }, 0)
      const registrationNumber = `${prefix}${String(Number.isSafeInteger(previous) ? previous + 1 : 1).padStart(4, '0')}`
      const createdRegistration = await tx.registration.create({ data: {
        registrationNumber,
        submitTokenHash,
        fullName: data.fullName,
        email: data.email,
        campus: data.campus,
        major: data.major,
        semester: data.semester,
        entryYear: data.entryYear,
        district: data.district,
        village: data.village,
        address: data.address,
        whatsapp: data.whatsapp,
        reasons: data.reasons,
        organizationExperience: data.organizationExperience || null,
        consentAt: new Date(),
        status: 'NEW',
      } })
      return { registration: createdRegistration, created: true }
    })
    if (created) {
      // Audit metadata must not include applicant PII.
      await eventBus.emit('audit.log', { action: 'CREATE', entity: 'Registration', entityId: registration.id, newData: JSON.stringify({ status: 'NEW' }) })
      await eventBus.emit('registration.created', { registrationId: registration.id })
    }
    return registration
  },

  /** Accepting a registration creates/updates one active Member record. */
  async updateStatus(id: string, status: RegStatus, adminId: string) {
    const actor = await requirePermissionForUser(adminId, 'registration.review')
    if (!isOrganizationAdminRole(actor.roleId) && !isSuperAdminRole(actor.roleId)) throw new ForbiddenError('Pendaftaran hanya dapat diproses Admin Organisasi.')
    let shouldSendInvite = false
    const updated = await prisma.$transaction(async (tx: TxClient) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`registration:${id}`}))`
    const registration = await tx.registration.findFirst({ where: { id, deletedAt: null } })
    if (!registration || registration.deletedAt) throw new NotFoundError('Pendaftaran tidak ditemukan.')

    if (registration.status === status) return registration
    if (!canTransitionRegistration(registration.status, status)) throw new ValidationError('Transisi status pendaftaran tidak valid.')
    shouldSendInvite = status === RegStatus.ACTIVE_MEMBER
      const next = await tx.registration.update({ where: { id }, data: { status, updatedBy: actor.id } })
      if (status === RegStatus.ACTIVE_MEMBER) {
        const semester = Number.parseInt(next.semester.replace(/\D/g, ''), 10)
        await tx.member.upsert({
          where: { registrationId: next.id },
          create: {
            registrationId: next.id,
            registrationNumber: next.registrationNumber,
            fullName: next.fullName,
            email: next.email,
            phone: next.whatsapp,
            campus: next.campus,
            studyProgram: next.major,
            semester: Number.isNaN(semester) ? null : semester,
            entryYear: next.entryYear,
            district: next.district,
            village: next.village,
            membershipStatus: 'ACTIVE_MEMBER',
            joinedAt: new Date(),
          },
          update: {
            registrationNumber: next.registrationNumber,
            fullName: next.fullName,
            email: next.email,
            phone: next.whatsapp,
            campus: next.campus,
            studyProgram: next.major,
            semester: Number.isNaN(semester) ? null : semester,
            entryYear: next.entryYear,
            district: next.district,
            village: next.village,
            membershipStatus: 'ACTIVE_MEMBER',
          },
        })
      }
      if (status === RegStatus.INACTIVE || status === RegStatus.ALUMNI) {
        await tx.member.updateMany({ where: { registrationId: next.id, deletedAt: null }, data: { membershipStatus: status } })
      }
      await tx.auditLog.create({
        data: {
          action: 'UPDATE', entity: 'Registration', entityId: next.id, userId: actor.id,
          oldData: JSON.stringify({ status: registration.status }), newData: JSON.stringify({ status }),
        },
      })
      return next
    })

    // Notification is secondary: membership activation remains successful if it fails.
    if (shouldSendInvite && process.env.WA_GROUP_INVITE_LINK) {
      const message = `Halo *${updated.fullName}*!\n\nPendaftaran Anda telah diterima sebagai anggota aktif IKMI Cirebon.\nSilakan bergabung ke grup WhatsApp kami:\n${process.env.WA_GROUP_INVITE_LINK}\n\n_Sistem Informasi Terpadu IKMI Cirebon_`
      void waService.sendMessage({ to: updated.whatsapp, message }).catch(async (error) => {
        await logRequestError(error, { workflow: 'registration.whatsapp_invite' })
      })
    }
    return updated
  },

  async archive(id: string, adminId: string) {
    const actor = await requirePermissionForUser(adminId, 'registration.review')
    if (!isOrganizationAdminRole(actor.roleId) && !isSuperAdminRole(actor.roleId)) throw new ForbiddenError('Pendaftaran hanya dapat diproses Admin Organisasi.')

    return prisma.$transaction(async (tx: TxClient) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`registration:${id}`}))`
      const registration = await tx.registration.findFirst({ where: { id, deletedAt: null } })
      if (!registration) throw new NotFoundError('Pendaftaran tidak ditemukan.')
      if (registration.status === RegStatus.NEW) throw new ValidationError('Pendaftaran baru harus ditinjau sebelum diarsipkan.')

      const archivedAt = new Date()
      const archived = await tx.registration.update({
        where: { id },
        data: { deletedAt: archivedAt, updatedBy: actor.id },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          entity: 'Registration',
          entityId: id,
          userId: actor.id,
          oldData: JSON.stringify({ status: registration.status, archived: false }),
          newData: JSON.stringify({ status: registration.status, archived: true }),
        },
      })
      return archived
    })
  },
}

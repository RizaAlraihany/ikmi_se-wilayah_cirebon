'use server'

import { createHmac } from 'node:crypto'
import { registrationService } from './services'
import { registrationCreateSchema, RegistrationCreateInput } from './schemas'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { rateLimit } from '@/core/security/rate-limiter'


import { checkHoneypot, SpamError } from '@/core/security/anti-spam'
import type { RegStatus } from '@prisma/client'
import { requireRegistrationReviewAccess } from './access'
import { safeActionError } from '@/core/errors/safe-action-error'
import { z } from 'zod'
import { env } from '@/core/config/env'
import { registrationSubmitRateLimit } from './domain'
import { readClientIp } from '@/core/security/login-rate-limit'
import { createRegistrationReceiptProof } from './receipt-proof'

export async function submitRegistrationAction(data: RegistrationCreateInput, submitToken: string) {
  try {
    const parsed = registrationCreateSchema.parse(data)
    checkHoneypot(parsed.bot_field)
    const token = z.string().uuid('Sesi pengiriman tidak valid. Muat ulang formulir lalu coba kembali.').parse(submitToken)

    const existing = await registrationService.findRegistrationBySubmitToken(token)
    if (existing?.registrationNumber) {
      return {
        success: true,
        registrationNumber: existing.registrationNumber,
        receiptProof: createRegistrationReceiptProof(existing.registrationNumber, env.AUTH_SECRET),
      }
    }

    const headerStore = await headers()
    const ip = readClientIp(headerStore.get('x-forwarded-for'), headerStore.get('x-real-ip'))
    const ipFingerprint = createHmac('sha256', env.AUTH_SECRET).update(ip).digest('hex')
    await rateLimit(`register:${ipFingerprint}`, registrationSubmitRateLimit(), 3600) // Valid submissions only; invalid form attempts do not consume the limit.

    const registration = await registrationService.submitRegistration(parsed, token)
    if (!registration.registrationNumber) throw new Error('Pendaftaran tersimpan tanpa nomor referensi.')
    revalidatePath('/admin/organization/registrations')
    return {
      success: true,
      registrationNumber: registration.registrationNumber,
      receiptProof: createRegistrationReceiptProof(registration.registrationNumber, env.AUTH_SECRET),
    }

  } catch (error) {
    if (error instanceof SpamError) return { error: 'Terdeteksi aktivitas spam' }
    return { error: await safeActionError(error, 'Pendaftaran belum dapat disimpan.', 'registration.submit') }
  }
}

export async function updateRegistrationStatusAction(id: string, status: RegStatus) {
  try {
    const actor = await requireRegistrationReviewAccess()
    await registrationService.updateStatus(id, status, actor.id)
    revalidatePath('/admin/organization/registrations')
    revalidatePath(`/admin/organization/registrations/${id}`)
    revalidatePath('/admin')
    return { success: true }
  } catch (error) {
    return { error: await safeActionError(error, 'Pendaftaran belum dapat diproses.', 'registration.review') }
  }
}

export async function archiveRegistrationAction(id: string) {
  try {
    const actor = await requireRegistrationReviewAccess()
    await registrationService.archive(id, actor.id)
    revalidatePath('/admin/organization/registrations')
    revalidatePath(`/admin/organization/registrations/${id}`)
    revalidatePath('/admin')
    return { success: true }
  } catch (error) {
    return { error: await safeActionError(error, 'Pendaftaran belum dapat diarsipkan.', 'registration.archive') }
  }
}

'use server'

import { revalidatePath } from 'next/cache'
import { ZodError } from 'zod'
import { requireAuth } from '@/core/authorization/guards'
import { AppError } from '@/core/errors/custom-errors'
import { logRequestError } from '@/core/monitoring/request-error'
import { parseJakartaCampaignDatetime } from './domain'
import { homepageBannerService } from './services'

function optionalString(value: FormDataEntryValue | null) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function campaignFormInput(formData: FormData) {
  return {
    internalTitle: formData.get('internalTitle'),
    phase: formData.get('phase'),
    headline: formData.get('headline'),
    supportingText: optionalString(formData.get('supportingText')),
    desktopImage: formData.get('desktopImage'),
    mobileImage: optionalString(formData.get('mobileImage')),
    ctaLabel: optionalString(formData.get('ctaLabel')),
    ctaUrl: optionalString(formData.get('ctaUrl')),
    status: formData.get('status') || 'DRAFT',
    priority: formData.get('priority') || 0,
    programId: optionalString(formData.get('programId')),
    startAt: parseJakartaCampaignDatetime(formData.get('startAt')),
    endAt: parseJakartaCampaignDatetime(formData.get('endAt')),
  }
}

async function safeActionError(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message || 'Data banner tidak valid.'
  if (error instanceof AppError && error.statusCode < 500) return error.message
  await logRequestError(error, { workflow: 'homepage_banner.action' })
  return 'Banner belum dapat disimpan. Coba lagi.'
}

async function currentActorId() {
  const actor = await requireAuth()
  return actor.id
}

function revalidateCampaignRoutes() {
  revalidatePath('/')
  revalidatePath('/admin/campaign')
}

export async function createHomepageBanner(formData: FormData) {
  try {
    const actorId = await currentActorId()
    const banner = await homepageBannerService.create(campaignFormInput(formData), actorId)
    revalidateCampaignRoutes()
    return { success: true as const, data: { id: banner.id } }
  } catch (error) {
    return { success: false as const, error: await safeActionError(error) }
  }
}

export async function updateHomepageBanner(id: string, formData: FormData) {
  try {
    const actorId = await currentActorId()
    const banner = await homepageBannerService.update(id, campaignFormInput(formData), actorId)
    revalidateCampaignRoutes()
    return { success: true as const, data: { id: banner.id } }
  } catch (error) {
    return { success: false as const, error: await safeActionError(error) }
  }
}

export async function archiveHomepageBanner(id: string) {
  try {
    const actorId = await currentActorId()
    await homepageBannerService.archive(id, actorId)
    revalidateCampaignRoutes()
    return { success: true as const }
  } catch (error) {
    return { success: false as const, error: await safeActionError(error) }
  }
}

export async function finishHomepageBanner(id: string, formData: FormData) {
  try {
    const actorId = await currentActorId()
    await homepageBannerService.finish(id, optionalString(formData.get('slug')), parseJakartaCampaignDatetime(formData.get('endAt')), actorId)
    revalidateCampaignRoutes()
    return { success: true as const }
  } catch (error) {
    return { success: false as const, error: await safeActionError(error) }
  }
}

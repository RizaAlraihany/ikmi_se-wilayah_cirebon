'use server'

import { createHash, createHmac, randomBytes } from 'node:crypto'
import { KaryaTulisStatus, Prisma } from '@prisma/client'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { isKomdigiAdminRole, isSuperAdminRole } from '@/core/auth/roles'
import { requirePermission } from '@/core/authorization/guards'
import { prisma } from '@/core/database/prisma'
import { logRequestError } from '@/core/monitoring/request-error'
import { ForbiddenError, NotFoundError, ValidationError } from '@/core/errors/custom-errors'
import { rateLimit } from '@/core/security/rate-limiter'
import { readClientIp } from '@/core/security/login-rate-limit'
import { env } from '@/core/config/env'
import { cloudinaryFolders, DOCX_IMPORT_ROOT, storageService } from '@/core/storage/storage-service'
import { validateDocumentSignature } from '@/core/storage/file-validator'
import { hasMeaningfulDirectWritingContent, submitKaryaTulisSchema } from './schemas'
import { nextSubmissionNumber, submissionPrefix, writingSubmissionRateLimit } from './domain'
import { cleanupStaleDocxImportAssets, discardDocxImportAssets, DocxImportError, finalizeDocxImportAssets, getPersistedDocxImportPublicIds, importDocxSubmission, isDocxImportAssetPersistedAndOwned, sanitizeDocxImportHtml, verifyDocxImportAssetManifest, type DocxImportAsset } from './docx-import'
import { sanitizeArticleHtml } from '@/features/blog/article-html'
import { acquireDocxDiscardLock, assertDocxDiscardRateLimit, docxDiscardClientIp, isDocxDiscardConsumed, markDocxDiscardConsumed, releaseDocxDiscardLock } from './docx-discard-security'
import { createWritingDocumentUpload, getStagedWritingDocument, verifyStagedWritingDocument } from './writing-document-upload'
import { createWritingInlineImageUpload, finalizeWritingInlineImageUpload } from './writing-inline-image-upload'

const revisionNotesSchema = z.string().trim().min(5, 'Catatan revisi minimal 5 karakter.').max(3000, 'Catatan revisi maksimal 3.000 karakter.')

function hashRevisionToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function requireWritingReviewAccess() {
  const user = await requirePermission('post.publish')
  if (!isKomdigiAdminRole(user.roleId) && !isSuperAdminRole(user.roleId)) {
    throw new ForbiddenError('Karya Tulis hanya dapat dikelola oleh Admin Komdigi.')
  }
  return user
}

async function validateSubmissionFile(formData: FormData) {
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    return { error: 'File dokumen wajib diunggah.' } as const
  }
  const validation = await validateDocumentSignature(file)
  if (!validation.valid) return { error: validation.error ?? 'File dokumen tidak valid.' } as const
  return { file } as const
}

export async function prepareWritingDocumentUploadAction(filename: string, contentType: string, size: number) {
  try {
    const headerList = await headers()
    const ip = headerList.get('x-forwarded-for') || 'unknown-ip'
    await rateLimit(`kirim_tulisan_document_upload_${ip}`, 10, 3600)
    return createWritingDocumentUpload(filename, contentType, size)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    return { error: message.includes('Terlalu banyak') ? message : 'Dokumen belum dapat disiapkan untuk diunggah.' }
  }
}

export async function discardWritingDocumentUploadAction(token: string) {
  const staged = verifyStagedWritingDocument(token)
  if (!staged) return { success: true, alreadyExpired: true }
  // Keep the asset private until its short-lived token expires. This prevents
  // a replayed discard request racing a submit and deleting an attached file.
  return { success: true, cleanupDeferred: true }
}

export async function prepareWritingInlineImageUploadAction(filename: string, contentType: string, size: number) {
  try {
    const headerList = await headers()
    const ip = headerList.get('x-forwarded-for') || 'unknown-ip'
    await rateLimit(`kirim_tulisan_inline_image_${ip}`, 20, 3600)
    return createWritingInlineImageUpload(filename, contentType, size)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    return { error: message.includes('Terlalu banyak') ? message : 'Gambar belum dapat diunggah. Silakan coba lagi.' }
  }
}

export async function finalizeWritingInlineImageUploadAction(token: string) {
  try {
    const headerList = await headers()
    const ip = headerList.get('x-forwarded-for') || 'unknown-ip'
    await rateLimit(`kirim_tulisan_inline_image_finalize_${ip}`, 20, 3600)
    const uploaded = await finalizeWritingInlineImageUpload(token)
    return 'error' in uploaded ? uploaded : { success: true as const, ...uploaded }
  } catch {
    return { error: 'Gambar belum dapat diunggah. Silakan coba lagi.' }
  }
}

export async function importWritingDocxAction(token: string) {
  try {
    const headerList = await headers()
    const ip = headerList.get('x-forwarded-for') || 'unknown-ip'
    await rateLimit('kirim_tulisan_docx_import_' + ip, 5, 3600)
    const staged = verifyStagedWritingDocument(token)
    if (!staged) return { success: false, error: 'Sesi unggah dokumen tidak valid atau sudah kedaluwarsa.' }
    if (!staged.filename.toLowerCase().endsWith('.docx')) return { success: false, error: 'Pilih file DOCX untuk menggunakan impor ke editor.' }
    const stagedDocument = await getStagedWritingDocument(token)
    if ('error' in stagedDocument) return { success: false, error: stagedDocument.error }
    const protectedPublicIds = await getPersistedDocxImportReferences()
    if (protectedPublicIds) await cleanupStaleDocxImportAssets(protectedPublicIds)
    return { success: true, ...(await importDocxSubmission(stagedDocument.file)) }
  } catch (error) {
    if (error instanceof DocxImportError) return { success: false, error: error.message }
    const message = error instanceof Error ? error.message : ''
    if (message.includes('Terlalu banyak')) return { success: false, error: message }
    await logRequestError(error, { workflow: 'writing.docx_import' })
    return { success: false, error: 'Dokumen DOCX belum dapat diimpor. Anda tetap dapat mengirimkannya sebagai lampiran.' }
  }
}

async function getPersistedDocxImportReferences(assets?: DocxImportAsset[], sessionId?: string) {
  try {
    const [submissions, posts] = await Promise.all([
      prisma.karyaTulis.findMany({ where: { content: { contains: DOCX_IMPORT_ROOT } }, select: { content: true } }),
      prisma.post.findMany({ where: { content: { contains: DOCX_IMPORT_ROOT } }, select: { content: true, writingSubmissionId: true } }),
    ])
    const persistedPublicIds = [...new Set([
      ...(submissions || []).flatMap((submission) => getPersistedDocxImportPublicIds(submission.content || '')),
      ...(posts || []).flatMap((post) => post.writingSubmissionId ? getPersistedDocxImportPublicIds(post.content || '') : []),
    ])]
    if (!assets || !sessionId) return persistedPublicIds

    const persistedContents = [
      ...(submissions || []).map((submission) => submission.content || ''),
      ...(posts || []).filter((post) => post.writingSubmissionId).map((post) => post.content || ''),
    ]
    return assets
      .filter((asset) => persistedContents.some((content) => isDocxImportAssetPersistedAndOwned(content, asset, sessionId)))
      .map((asset) => asset.publicId)
  } catch (error) {
    // Fail closed for cleanup: an unavailable reference lookup must not turn
    // a persisted image into a deletion candidate.
    await logRequestError(error, { workflow: 'writing.docx_reference_lookup' })
    return null
  }
}

export async function discardWritingDocxImportAction(sessionId: string, manifestToken: string) {
  const manifest = verifyDocxImportAssetManifest(manifestToken)
  if (!manifest || manifest.sessionId !== sessionId) {
    return { success: false, error: 'Sesi impor DOCX tidak valid atau sudah kedaluwarsa.' }
  }

  let lockToken: string | null = null
  try {
    if (await isDocxDiscardConsumed(manifest.sessionId)) return { success: true, alreadyDiscarded: true }

    const headerList = await headers()
    await assertDocxDiscardRateLimit(
      docxDiscardClientIp(headerList.get('x-forwarded-for'), headerList.get('x-real-ip')),
      manifest,
      manifestToken,
    )

    lockToken = await acquireDocxDiscardLock(manifest.sessionId)
    if (!lockToken) {
      return { success: false, error: 'Pembersihan gambar sementara sedang diproses. Silakan coba lagi.' }
    }

    const persistedPublicIds = await getPersistedDocxImportReferences(manifest.assets, manifest.sessionId)
    if (!persistedPublicIds) {
      return { success: false, error: 'Referensi tulisan belum dapat diverifikasi. Silakan coba lagi.' }
    }
    await discardDocxImportAssets(manifest.sessionId, persistedPublicIds)
    await markDocxDiscardConsumed(manifest)
    return { success: true }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Terlalu banyak')) {
      return { success: false, error: error.message }
    }
    await logRequestError(error, { workflow: 'writing.docx_discard' })
    return { success: false, error: 'Gambar sementara belum dapat dibersihkan.' }
  } finally {
    if (lockToken) {
      await releaseDocxDiscardLock(manifest.sessionId, lockToken).catch(async (error) => {
        await logRequestError(error, { workflow: 'writing.docx_discard_lock_release' })
      })
    }
  }
}

export async function submitKaryaTulisAction(formData: FormData) {
  try {
    if (formData.get('bot_field')) return { success: false, error: 'Spam terdeteksi.' }

    const parsed = submitKaryaTulisSchema.safeParse({
      title: formData.get('title'),
      category: formData.get('category'),
      topic: formData.get('topic') || undefined,
      summary: formData.get('summary') || undefined,
      content: formData.get('content'),
      authorName: formData.get('authorName'),
      authorEmail: formData.get('authorEmail'),
      authorWhatsapp: formData.get('authorWhatsapp'),
      authorStatus: formData.get('authorStatus'),
      authorUnit: formData.get('authorUnit') || undefined,
      consent: formData.get('consent'),
    })
    if (!parsed.success) return { success: false, error: 'Validasi form gagal', fieldErrors: parsed.error.flatten().fieldErrors }

    const rawSubmissionToken = formData.get('submissionToken')
    if (typeof rawSubmissionToken !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawSubmissionToken)) {
      return { success: false, error: 'Sesi formulir tidak valid. Muat ulang halaman sebelum mengirim.' }
    }
    const submissionToken = rawSubmissionToken.toLowerCase()
    const rawSubmissionSignal = formData.get('submissionSession')
    if (typeof rawSubmissionSignal !== 'string' || !z.string().uuid().safeParse(rawSubmissionSignal).success) {
      return { success: false, error: 'Sesi formulir tidak valid. Muat ulang halaman sebelum mengirim.' }
    }

    // A committed request may have lost its response. Return its original
    // receipt before applying the new-submission rate limit.
    const existingSubmission = await prisma.karyaTulis.findUnique({
      where: { idempotencyKey: submissionToken },
      select: { id: true, submissionNumber: true },
    })
    if (existingSubmission) {
      return { success: true, id: existingSubmission.id, submissionNumber: existingSubmission.submissionNumber, alreadySubmitted: true }
    }

    const rawDocumentToken = formData.get('stagedDocumentToken')
    const hasAttachment = typeof rawDocumentToken === 'string' && rawDocumentToken.length > 0
    const verifiedDocument = hasAttachment ? verifyStagedWritingDocument(rawDocumentToken) : null
    if (hasAttachment && !verifiedDocument) {
      return { success: false, error: 'Sesi unggah dokumen tidak valid atau sudah kedaluwarsa.' }
    }
    const rawImportSessionId = formData.get('docxImportSessionId')
    const rawImportManifest = formData.get('docxImportManifest')
    const importManifest = rawImportManifest ? verifyDocxImportAssetManifest(rawImportManifest) : null
    const suppliedSessionId = typeof rawImportSessionId === 'string' ? rawImportSessionId : ''
    if ((rawImportManifest && !importManifest) || (suppliedSessionId && (!importManifest || importManifest.sessionId !== suppliedSessionId))) {
      return { success: false, error: 'Sesi impor DOCX tidak valid atau sudah kedaluwarsa.' }
    }
    const sanitizedContent = sanitizeDocxImportHtml(parsed.data.content || '', typeof rawImportManifest === 'string' ? rawImportManifest : undefined)
    const hasDirectWriting = hasMeaningfulDirectWritingContent(sanitizedContent)
    if (!hasDirectWriting) {
      return { success: false, error: 'Isi tulisan wajib tersedia di editor. Impor DOCX atau tulis langsung sebelum mengirim.' }
    }
    // Count valid new-submit attempts only, and never include raw IP or client
    // session values in rate-limit keys that may appear in diagnostic logs.
    const headerList = await headers()
    const clientIp = readClientIp(headerList?.get('x-forwarded-for') ?? null, headerList?.get('x-real-ip') ?? null)
    const limit = writingSubmissionRateLimit()
    const ipFingerprint = createHmac('sha256', env.AUTH_SECRET).update(clientIp).digest('hex')
    const sessionFingerprint = createHmac('sha256', env.AUTH_SECRET).update(rawSubmissionSignal).digest('hex')
    await Promise.all([
      rateLimit(`kirim_tulisan:ip:${ipFingerprint}`, limit, 3600),
      rateLimit(`kirim_tulisan:session:${sessionFingerprint}`, limit, 3600),
    ])
    const stagedDocument = hasAttachment ? await getStagedWritingDocument(rawDocumentToken) : null
    if (stagedDocument && 'error' in stagedDocument) return { success: false, error: stagedDocument.error }
    const upload = stagedDocument && 'staged' in stagedDocument
      ? { publicId: stagedDocument.staged.publicId }
      : null
    const data = parsed.data

    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`kirim-tulisan:${submissionToken}`}))`
        const existing = await tx.karyaTulis.findUnique({
          where: { idempotencyKey: submissionToken },
          select: { id: true, submissionNumber: true },
        })
        if (existing) return { submission: existing, alreadySubmitted: true }

        const prefix = submissionPrefix()
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`
        const latest = await tx.karyaTulis.findFirst({ where: { submissionNumber: { startsWith: `${prefix}-` } }, orderBy: { submissionNumber: 'desc' }, select: { submissionNumber: true } })
        const submission = await tx.karyaTulis.create({
          data: {
            submissionNumber: nextSubmissionNumber(prefix, latest?.submissionNumber),
            idempotencyKey: submissionToken,
            title: data.title,
            category: data.category,
            topic: data.topic || null,
            summary: data.summary || null,
            authorName: data.authorName,
            authorEmail: data.authorEmail,
            authorWhatsapp: data.authorWhatsapp || null,
            authorStatus: data.authorStatus,
            authorUnit: data.authorUnit || null,
            consentAt: new Date(),
            content: hasDirectWriting ? sanitizedContent : null,
            fileUrl: null,
            filePublicId: upload?.publicId || null,
            status: KaryaTulisStatus.SUBMITTED,
          },
          select: { id: true, submissionNumber: true },
        })
        if (upload && stagedDocument && 'staged' in stagedDocument) {
          await tx.karyaTulisVersion.create({
            data: {
              karyaTulisId: submission.id,
              versionNumber: 1,
              originalFilename: stagedDocument.staged.filename,
              filePublicId: upload.publicId,
            },
          })
        }
        return { submission, alreadySubmitted: false }
      })
      if (result.alreadySubmitted && upload) {
        await storageService.deleteFile(upload.publicId, 'raw', 'authenticated').catch(async (cleanupError) => {
          await logRequestError(cleanupError, { workflow: 'writing.duplicate_attachment_cleanup' })
        })
      }
      if (result.alreadySubmitted && importManifest) {
        const protectedPublicIds = await getPersistedDocxImportReferences(importManifest.assets, importManifest.sessionId)
        if (protectedPublicIds) {
          await discardDocxImportAssets(importManifest.sessionId, protectedPublicIds).catch(async (cleanupError) => {
            await logRequestError(cleanupError, { workflow: 'writing.duplicate_docx_cleanup' })
          })
        }
      }
      if (!result.alreadySubmitted && importManifest && typeof rawImportManifest === 'string') {
        try {
          await finalizeDocxImportAssets(rawImportManifest, sanitizedContent)
        } catch (cleanupError) {
          // Submission is already durable. Reference-aware stale cleanup will
          // protect the referenced asset and retry removal of its temp tag.
          await logRequestError(cleanupError, { workflow: 'writing.docx_finalize' })
        }
      }
      revalidatePath('/admin/kirim-tulisan')
      return { success: true, id: result.submission.id, submissionNumber: result.submission.submissionNumber, alreadySubmitted: result.alreadySubmitted }
    } catch (error) {
      if (upload) await storageService.deleteFile(upload.publicId, 'raw', 'authenticated').catch(() => undefined)
      throw error
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Terjadi kesalahan sistem. Silakan coba lagi.'
    if (message.includes('Terlalu banyak')) return { success: false, error: message }
    await logRequestError(error, { workflow: 'writing.submit' })
    return { success: false, error: 'Terjadi kesalahan sistem. Silakan coba lagi.' }
  }
}

export async function getKaryaTulisQueue() {
  await requireWritingReviewAccess()
  return prisma.karyaTulis.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, submissionNumber: true, title: true, category: true, status: true, authorName: true, createdAt: true, reviewNotes: true,
      articleDraft: { select: { id: true } },
      versions: { select: { versionNumber: true, originalFilename: true }, orderBy: { versionNumber: 'desc' } },
    },
  })
}

export async function getKaryaTulisReviewDetail(id: string) {
  await requireWritingReviewAccess()
  const submission = await prisma.karyaTulis.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      submissionNumber: true,
      title: true,
      category: true,
      summary: true,
      content: true,
      status: true,
      authorName: true,
      createdAt: true,
      reviewNotes: true,
      articleDraft: { select: { id: true } },
      versions: { select: { versionNumber: true, originalFilename: true }, orderBy: { versionNumber: 'desc' } },
    },
  })

  if (!submission) return null
  return { ...submission, content: sanitizeArticleHtml(submission.content || '') }
}

export async function requestKaryaTulisRevisionAction(id: string, notes: string) {
  const user = await requireWritingReviewAccess()
  const parsedNotes = revisionNotesSchema.parse(notes)
  const submission = await prisma.karyaTulis.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } })
  if (!submission) throw new NotFoundError('Karya Tulis tidak ditemukan.')
  const revisionEligible: KaryaTulisStatus[] = [KaryaTulisStatus.SUBMITTED, KaryaTulisStatus.UNDER_REVIEW, KaryaTulisStatus.RESUBMITTED]
  if (!revisionEligible.includes(submission.status)) {
    throw new ForbiddenError('Status Karya Tulis tidak dapat dikembalikan untuk revisi.')
  }

  const rawToken = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  await prisma.$transaction([
    prisma.karyaTulis.update({
      where: { id },
      data: {
        status: KaryaTulisStatus.REVISION_REQUIRED,
        reviewNotes: parsedNotes,
        reviewedBy: user.id,
        reviewedAt: new Date(),
        revisionTokenHash: hashRevisionToken(rawToken),
        revisionTokenExpiresAt: expiresAt,
      },
    }),
    prisma.auditLog.create({
      data: { action: 'STATUS_CHANGE', entity: 'KaryaTulis', entityId: id, newData: JSON.stringify({ status: 'REVISION_REQUIRED' }), userId: user.id },
    }),
  ])
  revalidatePath('/admin/kirim-tulisan')
  return { success: true, revisionPath: `/kirim-tulisan/revisi/${rawToken}`, expiresAt: expiresAt.toISOString() }
}

export async function setKaryaTulisReviewStatusAction(id: string, status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED', notes?: string) {
  const user = await requireWritingReviewAccess()
  let reviewNotes = notes?.trim().slice(0, 3000) || null
  if (status === 'REJECTED') {
    const rejectionReason = revisionNotesSchema.safeParse(notes ?? '')
    if (!rejectionReason.success) {
      throw new ValidationError(rejectionReason.error.issues[0]?.message || 'Alasan penolakan wajib diisi.')
    }
    reviewNotes = rejectionReason.data
  }
  const submission = await prisma.karyaTulis.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } })
  if (!submission) throw new NotFoundError('Karya Tulis tidak ditemukan.')
  const reviewEligible: KaryaTulisStatus[] = [KaryaTulisStatus.SUBMITTED, KaryaTulisStatus.RESUBMITTED]
  const allowed = status === 'UNDER_REVIEW'
    ? reviewEligible.includes(submission.status)
    : submission.status === KaryaTulisStatus.UNDER_REVIEW
  if (!allowed) throw new ForbiddenError('Transisi status Karya Tulis tidak valid.')
  const nextStatus = status === 'UNDER_REVIEW' ? KaryaTulisStatus.UNDER_REVIEW : status === 'APPROVED' ? KaryaTulisStatus.APPROVED : KaryaTulisStatus.REJECTED
  await prisma.$transaction([
    prisma.karyaTulis.update({
      where: { id },
      data: { status: nextStatus, reviewNotes, reviewedBy: user.id, reviewedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { action: 'STATUS_CHANGE', entity: 'KaryaTulis', entityId: id, newData: JSON.stringify({ status }), userId: user.id },
    }),
  ])
  revalidatePath('/admin/kirim-tulisan')
  return { success: true }
}

export async function createArticleDraftFromKaryaTulisAction(id: string) {
  const user = await requireWritingReviewAccess()
  const submission = await prisma.karyaTulis.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, submissionNumber: true, title: true, content: true, category: true, summary: true, authorName: true, status: true, articleDraft: { select: { id: true } } },
  })
    if (!submission) throw new NotFoundError('Karya Tulis tidak ditemukan.')
    if (submission.articleDraft) return { success: true, postId: submission.articleDraft.id, existing: true }
    if (submission.status !== KaryaTulisStatus.APPROVED) throw new ForbiddenError('Hanya Karya Tulis APPROVED yang dapat dibuat menjadi draft.')
    const content = sanitizeArticleHtml(submission.content || '')
    if (!hasMeaningfulDirectWritingContent(content)) {
      throw new ValidationError('Naskah belum memiliki isi yang dapat ditinjau. Minta penulis mengirim revisi berisi naskah sebelum membuat draft.')
    }
    const categorySlug = submission.category?.trim().toLowerCase()
    if (!categorySlug) {
      throw new ValidationError('Kategori tulisan belum tersedia. Lengkapi kategori kiriman sebelum membuat draf publikasi.')
    }
    const category = await prisma.category.findFirst({ where: { slug: categorySlug, deletedAt: null }, select: { id: true } })
  if (!category) throw new NotFoundError('Kategori publikasi tujuan tidak ditemukan.')
  const baseSlug = submission.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 130) || 'draft-tulisan'
  const slug = `${baseSlug}-${submission.submissionNumber.toLowerCase()}`
  let result: { id: string }
  try {
    result = await prisma.$transaction(async (tx) => {
        const post = await tx.post.create({ data: { title: submission.title, slug, content, excerpt: submission.summary, thumbnailUrl: '', status: 'DRAFT', authorId: user.id, authorName: submission.authorName, categoryId: category.id, writingSubmissionId: submission.id, createdBy: user.id }, select: { id: true } })
      await tx.karyaTulis.update({ where: { id: submission.id }, data: { status: KaryaTulisStatus.ARTICLE_DRAFT_CREATED, updatedBy: user.id } })
      await tx.auditLog.create({ data: { action: 'CREATE', entity: 'Post', entityId: post.id, userId: user.id, newData: JSON.stringify({ writingSubmissionId: submission.id, status: 'DRAFT' }) } })
      return post
    })
  } catch (error) {
    // The unique writingSubmissionId is the final concurrency guard. A
    // competing approval may create the draft after our first lookup; return
    // that same draft instead of surfacing a P2002 to the reviewer.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error
    const existing = await prisma.post.findFirst({ where: { writingSubmissionId: submission.id }, select: { id: true } })
    if (!existing) throw error
    revalidatePath('/admin/kirim-tulisan')
    revalidatePath('/admin/cms/posts')
    return { success: true, postId: existing.id, existing: true }
  }
  revalidatePath('/admin/kirim-tulisan')
  revalidatePath('/admin/cms/posts')
  return { success: true, postId: result.id, existing: false }
}

export async function getKaryaTulisRevisionTokenState(token: string) {
  if (!/^[A-Za-z0-9_-]{30,}$/.test(token)) return null
  return prisma.karyaTulis.findFirst({
    where: {
      revisionTokenHash: hashRevisionToken(token),
      revisionTokenExpiresAt: { gt: new Date() },
      status: KaryaTulisStatus.REVISION_REQUIRED,
      deletedAt: null,
    },
    select: { id: true, title: true, reviewNotes: true, revisionTokenExpiresAt: true },
  })
}

export async function submitKaryaTulisRevisionAction(token: string, formData: FormData) {
  try {
    const headerList = await headers()
    const ip = headerList.get('x-forwarded-for') || 'unknown-ip'
    await rateLimit(`kirim_tulisan_revisi_${ip}`, 5, 3600)
    if (formData.get('bot_field')) return { success: false, error: 'Spam terdeteksi.' }

    const submission = await getKaryaTulisRevisionTokenState(token)
    if (!submission) return { success: false, error: 'Tautan revisi tidak valid atau sudah kedaluwarsa.' }
    const validatedFile = await validateSubmissionFile(formData)
    if ('error' in validatedFile) return { success: false, error: validatedFile.error }
    const upload = await storageService.uploadPrivateDocument(validatedFile.file, cloudinaryFolders.writingSubmissions)

    try {
      await prisma.$transaction(async (tx) => {
        const previous = await tx.karyaTulisVersion.aggregate({ where: { karyaTulisId: submission.id }, _max: { versionNumber: true } })
        await tx.karyaTulisVersion.create({
          data: {
            karyaTulisId: submission.id,
            versionNumber: (previous._max.versionNumber ?? 0) + 1,
            originalFilename: validatedFile.file.name,
            filePublicId: upload.publicId,
          },
        })
        await tx.karyaTulis.update({
          where: { id: submission.id },
          data: {
            fileUrl: null,
            filePublicId: upload.publicId,
            status: KaryaTulisStatus.RESUBMITTED,
            revisionTokenHash: null,
            revisionTokenExpiresAt: null,
          },
        })
      })
      revalidatePath('/admin/kirim-tulisan')
      return { success: true }
    } catch (error) {
      await storageService.deleteFile(upload.publicId, 'raw').catch(() => undefined)
      throw error
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Terjadi kesalahan sistem.'
    if (message.includes('Terlalu banyak')) return { success: false, error: message }
    await logRequestError(error, { workflow: 'writing.revision_submit' })
    return { success: false, error: 'Terjadi kesalahan sistem. Silakan coba lagi.' }
  }
}

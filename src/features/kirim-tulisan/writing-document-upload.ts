import 'server-only'

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { cloudinary } from '@/core/storage/cloudinary'
import { env } from '@/core/config/env'
import { MAX_DOCUMENT_SIZE, validateDocumentSignature } from '@/core/storage/file-validator'
import { cloudinaryFolders, storageService } from '@/core/storage/storage-service'

const DOCUMENT_MIME_BY_EXTENSION = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pdf': 'application/pdf',
} as const
const STAGING_PREFIX = `ikmi/${cloudinaryFolders.writingSubmissions}/pending`
const MAX_TOKEN_AGE_MS = 60 * 60 * 1000
const STALE_UPLOAD_AFTER_MS = 24 * 60 * 60 * 1000
const STALE_SWEEP_PAGE_SIZE = 100
const STALE_SWEEP_MAX_PAGES = 10

export type StagedWritingDocument = {
  sessionId: string
  publicId: string
  filename: string
  contentType: string
  size: number
  issuedAt: number
}

function sign(payload: string) {
  return createHmac('sha256', env.AUTH_SECRET).update(payload).digest('base64url')
}

function createToken(document: StagedWritingDocument) {
  const payload = Buffer.from(JSON.stringify({ v: 1, ...document })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function verifyStagedWritingDocument(value: unknown): StagedWritingDocument | null {
  if (typeof value !== 'string' || value.length > 4096) return null
  const [payload, signature, extra] = value.split('.')
  if (!payload || !signature || extra) return null
  const received = Buffer.from(signature, 'base64url')
  const expected = Buffer.from(sign(payload), 'base64url')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null

  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>
    if (value.v !== 1 || typeof value.sessionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.sessionId)) return null
    if (typeof value.filename !== 'string' || value.filename.length > 255 || /[\u0000-\u001f\u007f]/.test(value.filename)) return null
    if (typeof value.contentType !== 'string' || !(Object.values(DOCUMENT_MIME_BY_EXTENSION) as string[]).includes(value.contentType)) return null
    const extension = value.filename.slice(value.filename.lastIndexOf('.')).toLowerCase() as keyof typeof DOCUMENT_MIME_BY_EXTENSION
    if (DOCUMENT_MIME_BY_EXTENSION[extension] !== value.contentType) return null
    if (typeof value.size !== 'number' || !Number.isInteger(value.size) || value.size < 1 || value.size > MAX_DOCUMENT_SIZE) return null
    if (typeof value.issuedAt !== 'number' || Date.now() - value.issuedAt > MAX_TOKEN_AGE_MS || value.issuedAt > Date.now() + 60_000) return null
    const expectedPublicId = `${STAGING_PREFIX}/${value.sessionId}`
    if (value.publicId !== expectedPublicId) return null
    return value as StagedWritingDocument
  } catch {
    return null
  }
}

export function createWritingDocumentUpload(filename: string, contentType: string, size: number) {
  const safeFilename = filename.trim()
  const extension = safeFilename.slice(safeFilename.lastIndexOf('.')).toLowerCase() as keyof typeof DOCUMENT_MIME_BY_EXTENSION
  if (!safeFilename || safeFilename.length > 255 || /[\u0000-\u001f\u007f]/.test(safeFilename)) {
    return { error: 'Nama file tidak valid atau terlalu panjang.' } as const
  }
  if (DOCUMENT_MIME_BY_EXTENSION[extension] !== contentType) {
    return { error: 'Format file harus PDF atau DOCX dengan tipe file yang sesuai.' } as const
  }
  if (!Number.isInteger(size) || size < 1 || size > MAX_DOCUMENT_SIZE) {
    return { error: 'Ukuran dokumen maksimal 10 MB.' } as const
  }

  const sessionId = randomUUID()
  const publicId = `${STAGING_PREFIX}/${sessionId}`
  const timestamp = Math.floor(Date.now() / 1000)
  const params = { overwrite: false, public_id: publicId, timestamp, type: 'authenticated' }
  const token = createToken({ sessionId, publicId, filename: safeFilename, contentType, size, issuedAt: Date.now() })
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/raw/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    publicId,
    params,
    signature: cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET),
    token,
  } as const
}

export async function getStagedWritingDocument(token: unknown) {
  const staged = verifyStagedWritingDocument(token)
  if (!staged) return { error: 'Sesi unggah dokumen tidak valid atau sudah kedaluwarsa.' } as const

  const resource = await cloudinary.api.resource(staged.publicId, { resource_type: 'raw', type: 'authenticated' }) as {
    public_id?: string
    resource_type?: string
    type?: string
    bytes?: number
  }
  if (resource.public_id !== staged.publicId || resource.resource_type !== 'raw' || resource.type !== 'authenticated') {
    return { error: 'Dokumen belum tersedia untuk diproses.' } as const
  }
  if (resource.bytes !== staged.size || resource.bytes > MAX_DOCUMENT_SIZE) {
    return { error: 'Ukuran dokumen tidak sesuai atau melebihi 10 MB.' } as const
  }

  const extension = staged.filename.slice(staged.filename.lastIndexOf('.')).toLowerCase().slice(1)
  const url = cloudinary.utils.private_download_url(staged.publicId, extension, {
    resource_type: 'raw',
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 5 * 60,
    attachment: false,
  })
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) })
  if (!response.ok) return { error: 'Dokumen belum dapat dibaca dari penyimpanan.' } as const
  const buffer = await response.arrayBuffer()
  if (buffer.byteLength !== staged.size || buffer.byteLength > MAX_DOCUMENT_SIZE) {
    return { error: 'Ukuran dokumen tidak sesuai atau melebihi 10 MB.' } as const
  }
  const file = new File([buffer], staged.filename, { type: staged.contentType })
  const validation = await validateDocumentSignature(file)
  if (!validation.valid) return { error: validation.error || 'Isi dokumen tidak valid.' } as const
  return { staged, file } as const
}

export async function cleanupStaleWritingDocuments(protectedPublicIds: string[], now = new Date()) {
  const protectedIds = new Set(protectedPublicIds)
  const staleBefore = now.getTime() - STALE_UPLOAD_AFTER_MS
  let nextCursor: string | undefined
  let scanned = 0
  let deleted = 0
  let pages = 0
  let truncated = false

  do {
    const result = await cloudinary.api.resources({
      resource_type: 'raw',
      type: 'authenticated',
      prefix: `${STAGING_PREFIX}/`,
      max_results: STALE_SWEEP_PAGE_SIZE,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    }) as { resources?: Array<{ public_id?: string; created_at?: string }>; next_cursor?: string }
    pages += 1
    const resources = result.resources || []
    scanned += resources.length

    for (const resource of resources) {
      const publicId = resource.public_id || ''
      const createdAt = resource.created_at ? new Date(resource.created_at).getTime() : NaN
      const stagedId = publicId.startsWith(`${STAGING_PREFIX}/`) ? publicId.slice(STAGING_PREFIX.length + 1) : ''
      const validStagedPath = /^[0-9a-f-]{36}$/i.test(stagedId)
      if (!validStagedPath || !Number.isFinite(createdAt) || createdAt >= staleBefore || protectedIds.has(publicId)) continue
      await storageService.deleteFile(publicId, 'raw', 'authenticated')
      deleted += 1
    }

    truncated = pages >= STALE_SWEEP_MAX_PAGES && Boolean(result.next_cursor)
    nextCursor = truncated ? undefined : result.next_cursor
  } while (nextCursor)

  return { scanned, deleted, truncated }
}

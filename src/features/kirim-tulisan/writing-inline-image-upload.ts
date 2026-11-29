import 'server-only'

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { cloudinary } from '@/core/storage/cloudinary'
import { env } from '@/core/config/env'
import { validateImageSignature } from '@/core/storage/file-validator'
import { cloudinaryFolders, storageService } from '@/core/storage/storage-service'

const IMAGE_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
} as const
export const MAX_WRITING_INLINE_IMAGE_SIZE = 5 * 1024 * 1024
const STAGING_PREFIX = `ikmi/${cloudinaryFolders.writingSubmissions}/pending-inline-images`
const MAX_TOKEN_AGE_MS = 60 * 60 * 1000
const STALE_UPLOAD_AFTER_MS = 24 * 60 * 60 * 1000

type StagedWritingImage = {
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

function createToken(staged: StagedWritingImage) {
  const payload = Buffer.from(JSON.stringify({ v: 1, ...staged })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

function verifyToken(value: unknown): StagedWritingImage | null {
  if (typeof value !== 'string' || value.length > 4096) return null
  const [payload, signature, extra] = value.split('.')
  if (!payload || !signature || extra) return null
  const received = Buffer.from(signature, 'base64url')
  const expected = Buffer.from(sign(payload), 'base64url')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>
    if (parsed.v !== 1 || typeof parsed.sessionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(parsed.sessionId)) return null
    if (typeof parsed.filename !== 'string' || parsed.filename.length > 255 || /[\u0000-\u001f\u007f]/.test(parsed.filename)) return null
    if (typeof parsed.contentType !== 'string' || !(Object.values(IMAGE_TYPES) as string[]).includes(parsed.contentType)) return null
    const extension = parsed.filename.slice(parsed.filename.lastIndexOf('.')).toLowerCase() as keyof typeof IMAGE_TYPES
    if (IMAGE_TYPES[extension] !== parsed.contentType) return null
    if (typeof parsed.size !== 'number' || !Number.isInteger(parsed.size) || parsed.size < 1 || parsed.size > MAX_WRITING_INLINE_IMAGE_SIZE) return null
    if (typeof parsed.issuedAt !== 'number' || Date.now() - parsed.issuedAt > MAX_TOKEN_AGE_MS || parsed.issuedAt > Date.now() + 60_000) return null
    if (parsed.publicId !== `${STAGING_PREFIX}/${parsed.sessionId}`) return null
    return parsed as StagedWritingImage
  } catch {
    return null
  }
}

export function createWritingInlineImageUpload(filename: string, contentType: string, size: number) {
  const safeFilename = filename.trim()
  const extension = safeFilename.slice(safeFilename.lastIndexOf('.')).toLowerCase() as keyof typeof IMAGE_TYPES
  if (!safeFilename || safeFilename.length > 255 || /[\u0000-\u001f\u007f]/.test(safeFilename)) {
    return { error: 'Nama file tidak valid atau terlalu panjang.' } as const
  }
  if (IMAGE_TYPES[extension] !== contentType) return { error: 'Gambar harus JPG, PNG, atau WebP dengan tipe file yang sesuai.' } as const
  if (!Number.isInteger(size) || size < 1 || size > MAX_WRITING_INLINE_IMAGE_SIZE) return { error: 'Ukuran gambar maksimal 5 MiB.' } as const

  const sessionId = randomUUID()
  const publicId = `${STAGING_PREFIX}/${sessionId}`
  const timestamp = Math.floor(Date.now() / 1000)
  const params = { overwrite: false, public_id: publicId, timestamp, type: 'authenticated' }
  const token = createToken({ sessionId, publicId, filename: safeFilename, contentType, size, issuedAt: Date.now() })
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    publicId,
    params,
    signature: cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET),
    token,
  } as const
}

export async function finalizeWritingInlineImageUpload(token: unknown) {
  const staged = verifyToken(token)
  if (!staged) return { error: 'Sesi unggah gambar tidak valid atau sudah kedaluwarsa.' } as const
  const resource = await cloudinary.api.resource(staged.publicId, { resource_type: 'image', type: 'authenticated' }) as {
    public_id?: string; resource_type?: string; type?: string; bytes?: number
  }
  if (resource.public_id !== staged.publicId || resource.resource_type !== 'image' || resource.type !== 'authenticated') {
    return { error: 'Gambar belum tersedia untuk diproses.' } as const
  }
  if (resource.bytes !== staged.size || resource.bytes > MAX_WRITING_INLINE_IMAGE_SIZE) return { error: 'Ukuran gambar tidak sesuai atau melebihi 5 MiB.' } as const

  const extension = staged.filename.slice(staged.filename.lastIndexOf('.')).toLowerCase().slice(1)
  const url = cloudinary.utils.private_download_url(staged.publicId, extension, {
    resource_type: 'image', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 5 * 60, attachment: false,
  })
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) })
  if (!response.ok) return { error: 'Gambar belum dapat dibaca dari penyimpanan.' } as const
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength !== staged.size || bytes.byteLength > MAX_WRITING_INLINE_IMAGE_SIZE) return { error: 'Ukuran gambar tidak sesuai atau melebihi 5 MiB.' } as const
  const file = new File([bytes], staged.filename, { type: staged.contentType })
  const validation = await validateImageSignature(file)
  if (!validation.valid) return { error: validation.error || 'Isi file gambar tidak valid.' } as const
  const uploaded = await storageService.uploadImage(file, cloudinaryFolders.writingSubmissions)
  return { url: uploaded.secureUrl, publicId: uploaded.publicId } as const
}

export async function cleanupStaleWritingInlineImages(now = new Date()) {
  const staleBefore = now.getTime() - STALE_UPLOAD_AFTER_MS
  let nextCursor: string | undefined
  let scanned = 0
  let deleted = 0
  let pages = 0
  let truncated = false
  do {
    const result = await cloudinary.api.resources({
      resource_type: 'image', type: 'authenticated', prefix: `${STAGING_PREFIX}/`, max_results: 100,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    }) as { resources?: Array<{ public_id?: string; created_at?: string }>; next_cursor?: string }
    pages += 1
    const resources = result.resources || []
    scanned += resources.length
    for (const resource of resources) {
      const publicId = resource.public_id || ''
      const sessionId = publicId.startsWith(`${STAGING_PREFIX}/`) ? publicId.slice(STAGING_PREFIX.length + 1) : ''
      const createdAt = resource.created_at ? new Date(resource.created_at).getTime() : NaN
      if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !Number.isFinite(createdAt) || createdAt >= staleBefore) continue
      await storageService.deleteFile(publicId, 'image', 'authenticated')
      deleted += 1
    }
    truncated = pages >= 10 && Boolean(result.next_cursor)
    nextCursor = truncated ? undefined : result.next_cursor
  } while (nextCursor)
  return { scanned, deleted, truncated }
}

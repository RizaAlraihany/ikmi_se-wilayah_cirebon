import { cleanupStaleWritingInlineImages, createWritingInlineImageUpload, finalizeWritingInlineImageUpload } from '@/features/kirim-tulisan/writing-inline-image-upload'
import { cloudinary } from '@/core/storage/cloudinary'
import { validateImageSignature } from '@/core/storage/file-validator'

jest.mock('@/core/config/env', () => ({ env: {
  AUTH_SECRET: 'a'.repeat(48),
  CLOUDINARY_CLOUD_NAME: 'ikmi-test',
  CLOUDINARY_API_KEY: 'public-api-key',
  CLOUDINARY_API_SECRET: 'private-api-secret',
} }))

jest.mock('@/core/storage/file-validator', () => ({ validateImageSignature: jest.fn().mockResolvedValue({ valid: true }) }))
jest.mock('@/core/storage/cloudinary', () => ({ cloudinary: {
  utils: {
    api_sign_request: jest.fn(() => 'cloudinary-signature'),
    private_download_url: jest.fn(() => 'https://res.cloudinary.com/ikmi-test/image/authenticated/test.png'),
  },
  api: { resource: jest.fn(), resources: jest.fn() },
} }))
jest.mock('@/core/storage/storage-service', () => ({
  cloudinaryFolders: { writingSubmissions: 'writing-submissions' },
  storageService: { uploadImage: jest.fn().mockResolvedValue({ secureUrl: 'https://res.cloudinary.com/ikmi/image/upload/final.png', publicId: 'final' }), deleteFile: jest.fn() },
}))

const cloudinaryMock = cloudinary as unknown as { utils: { api_sign_request: jest.Mock; private_download_url: jest.Mock }; api: { resource: jest.Mock; resources: jest.Mock } }
const storageService = jest.requireMock('@/core/storage/storage-service').storageService as { uploadImage: jest.Mock; deleteFile: jest.Mock }

describe('private staged writing inline images', () => {
  beforeEach(() => jest.clearAllMocks())

  it('creates an authenticated signed upload up to the 5 MiB limit', () => {
    const upload = createWritingInlineImageUpload('photo.webp', 'image/webp', 5 * 1024 * 1024)
    expect('error' in upload).toBe(false)
    if ('error' in upload) return
    expect(upload.uploadUrl).toBe('https://api.cloudinary.com/v1_1/ikmi-test/image/upload')
    expect(upload.params).toEqual(expect.objectContaining({ type: 'authenticated', overwrite: false, public_id: upload.publicId }))
    expect(upload.publicId).toMatch(/^ikmi\/writing-submissions\/pending-inline-images\/[0-9a-f-]{36}$/i)
    expect(cloudinaryMock.utils.api_sign_request).toHaveBeenCalledWith(upload.params, 'private-api-secret')
  })

  it('rejects oversized images and unsupported types before signing', () => {
    expect(createWritingInlineImageUpload('photo.png', 'image/png', 5 * 1024 * 1024 + 1)).toEqual({ error: 'Ukuran gambar maksimal 5 MiB.' })
    expect(createWritingInlineImageUpload('photo.heic', 'image/heic', 10)).toEqual({ error: 'Gambar harus JPG, PNG, atau WebP dengan tipe file yang sesuai.' })
    expect(cloudinaryMock.utils.api_sign_request).not.toHaveBeenCalled()
  })

  it('downloads, verifies, and republishes staged bytes only after server-side validation', async () => {
    const upload = createWritingInlineImageUpload('photo.png', 'image/png', 4)
    if ('error' in upload) throw new Error(upload.error)
    cloudinaryMock.api.resource.mockResolvedValue({ public_id: upload.publicId, resource_type: 'image', type: 'authenticated', bytes: 4 })
    const previousFetch = globalThis.fetch
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer }) })
    try {
      await expect(finalizeWritingInlineImageUpload(upload.token)).resolves.toEqual({ url: 'https://res.cloudinary.com/ikmi/image/upload/final.png', publicId: 'final' })
      expect(cloudinaryMock.api.resource).toHaveBeenCalledWith(upload.publicId, { resource_type: 'image', type: 'authenticated' })
      expect(validateImageSignature).toHaveBeenCalledWith(expect.any(File))
      expect(storageService.uploadImage).toHaveBeenCalledWith(expect.any(File), 'writing-submissions')
    } finally {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: previousFetch })
      else Reflect.deleteProperty(globalThis, 'fetch')
    }
  })

  it('refuses tampered manifests and sweeps only old assets under the staging prefix', async () => {
    const upload = createWritingInlineImageUpload('photo.png', 'image/png', 4)
    if ('error' in upload) throw new Error(upload.error)
    await expect(finalizeWritingInlineImageUpload(upload.token + 'x')).resolves.toEqual({ error: 'Sesi unggah gambar tidak valid atau sudah kedaluwarsa.' })
    const now = new Date('2026-09-24T12:00:00Z')
    const old = new Date(now.getTime() - 25 * 60 * 60 * 1000).toISOString()
    cloudinaryMock.api.resources.mockResolvedValue({ resources: [
      { public_id: 'ikmi/writing-submissions/pending-inline-images/00000000-0000-4000-8000-000000000030', created_at: old },
      { public_id: 'ikmi/writing-submissions/other/00000000-0000-4000-8000-000000000031', created_at: old },
    ] })
    await expect(cleanupStaleWritingInlineImages(now)).resolves.toEqual({ scanned: 2, deleted: 1, truncated: false })
    expect(storageService.deleteFile).toHaveBeenCalledWith('ikmi/writing-submissions/pending-inline-images/00000000-0000-4000-8000-000000000030', 'image', 'authenticated')
  })
})

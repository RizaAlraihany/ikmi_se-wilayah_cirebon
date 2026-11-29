import { cleanupStaleWritingDocuments, createWritingDocumentUpload, getStagedWritingDocument, verifyStagedWritingDocument } from '@/features/kirim-tulisan/writing-document-upload'
import { cloudinary } from '@/core/storage/cloudinary'
import { MAX_DOCUMENT_SIZE } from '@/core/storage/file-validator'
import { validateDocumentSignature } from '@/core/storage/file-validator'

jest.mock('@/core/config/env', () => ({ env: {
  AUTH_SECRET: 'a'.repeat(48),
  CLOUDINARY_CLOUD_NAME: 'ikmi-test',
  CLOUDINARY_API_KEY: 'public-api-key',
  CLOUDINARY_API_SECRET: 'private-api-secret',
} }))

jest.mock('@/core/storage/file-validator', () => ({
  MAX_DOCUMENT_SIZE: 10 * 1024 * 1024,
  validateDocumentSignature: jest.fn().mockResolvedValue({ valid: true }),
}))

jest.mock('@/core/storage/cloudinary', () => ({ cloudinary: {
  utils: {
    api_sign_request: jest.fn(() => 'cloudinary-signature'),
    private_download_url: jest.fn(() => 'https://res.cloudinary.com/ikmi-test/raw/authenticated/test.docx'),
  },
  api: { resource: jest.fn(), resources: jest.fn() },
} }))

jest.mock('@/core/storage/storage-service', () => ({ cloudinaryFolders: { writingSubmissions: 'writing-submissions' }, storageService: { deleteFile: jest.fn() } }))

const cloudinaryMock = cloudinary as unknown as {
  utils: { api_sign_request: jest.Mock; private_download_url: jest.Mock }
  api: { resource: jest.Mock; resources: jest.Mock }
}
const { storageService } = jest.requireMock('@/core/storage/storage-service') as { storageService: { deleteFile: jest.Mock } }

describe('private staged writing documents', () => {
  beforeEach(() => jest.clearAllMocks())

  it('signs private raw uploads up to the 10 MiB product limit', () => {
    const upload = createWritingDocumentUpload('karya.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', MAX_DOCUMENT_SIZE)

    expect('error' in upload).toBe(false)
    if ('error' in upload) return
    expect(upload.params).toEqual(expect.objectContaining({ overwrite: false, type: 'authenticated', public_id: upload.publicId }))
    expect(upload.publicId).toMatch(/^ikmi\/writing-submissions\/pending\/[0-9a-f-]{36}$/i)
    expect(upload.uploadUrl).toBe('https://api.cloudinary.com/v1_1/ikmi-test/raw/upload')
    expect(cloudinaryMock.utils.api_sign_request).toHaveBeenCalledWith(upload.params, 'private-api-secret')
    expect(verifyStagedWritingDocument(upload.token)).toEqual(expect.objectContaining({ filename: 'karya.docx', size: MAX_DOCUMENT_SIZE, publicId: upload.publicId }))
  })

  it('rejects files above 10 MiB and filename or MIME mismatches before issuing a signature', () => {
    expect(createWritingDocumentUpload('karya.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', MAX_DOCUMENT_SIZE + 1)).toEqual({ error: 'Ukuran dokumen maksimal 10 MB.' })
    expect(createWritingDocumentUpload('karya.pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 100)).toEqual({ error: 'Format file harus PDF atau DOCX dengan tipe file yang sesuai.' })
    expect(cloudinaryMock.utils.api_sign_request).not.toHaveBeenCalled()
  })

  it('rejects tampered or expired upload manifests', () => {
    const upload = createWritingDocumentUpload('karya.pdf', 'application/pdf', 100)
    expect('error' in upload).toBe(false)
    if ('error' in upload) return
    expect(verifyStagedWritingDocument(upload.token + 'x')).toBeNull()
    jest.useFakeTimers().setSystemTime(Date.now() + 61 * 60 * 1000)
    expect(verifyStagedWritingDocument(upload.token)).toBeNull()
    jest.useRealTimers()
  })

  it('re-reads and validates the private Cloudinary asset before exposing it to DOCX import', async () => {
    const upload = createWritingDocumentUpload('karya.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 4)
    expect('error' in upload).toBe(false)
    if ('error' in upload) return
    cloudinaryMock.api.resource.mockResolvedValue({ public_id: upload.publicId, resource_type: 'raw', type: 'authenticated', bytes: 4 })
    const previousFetch = globalThis.fetch
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]).buffer }) })

    try {
      const result = await getStagedWritingDocument(upload.token)
      if ('error' in result) throw new Error(result.error)
      if (!('error' in result)) expect(result.file.name).toBe('karya.docx')
      expect(validateDocumentSignature).toHaveBeenCalledWith(expect.any(File))
      expect(cloudinaryMock.api.resource).toHaveBeenCalledWith(upload.publicId, { resource_type: 'raw', type: 'authenticated' })
      expect(cloudinaryMock.utils.private_download_url).toHaveBeenCalledWith(upload.publicId, 'docx', expect.objectContaining({ resource_type: 'raw', type: 'authenticated' }))
    } finally {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: previousFetch })
      else Reflect.deleteProperty(globalThis, 'fetch')
    }
  })

  it('fails closed when the uploaded asset size differs from the signed file size', async () => {
    const upload = createWritingDocumentUpload('karya.pdf', 'application/pdf', 100)
    expect('error' in upload).toBe(false)
    if ('error' in upload) return
    cloudinaryMock.api.resource.mockResolvedValue({ public_id: upload.publicId, resource_type: 'raw', type: 'authenticated', bytes: 101 })

    await expect(getStagedWritingDocument(upload.token)).resolves.toEqual({ error: 'Ukuran dokumen tidak sesuai atau melebihi 10 MB.' })
  })

  it('sweeps only expired pending documents that are not referenced by a submission', async () => {
    const now = new Date('2026-09-24T12:00:00Z')
    const old = new Date(now.getTime() - 25 * 60 * 60 * 1000).toISOString()
    cloudinaryMock.api.resources.mockResolvedValue({
      resources: [
        { public_id: 'ikmi/writing-submissions/pending/00000000-0000-4000-8000-000000000030', created_at: old },
        { public_id: 'ikmi/writing-submissions/pending/00000000-0000-4000-8000-000000000031', created_at: old },
        { public_id: 'ikmi/writing-submissions/pending/00000000-0000-4000-8000-000000000032', created_at: now.toISOString() },
        { public_id: 'ikmi/writing-submissions/other/00000000-0000-4000-8000-000000000033', created_at: old },
      ],
    })

    await expect(cleanupStaleWritingDocuments(['ikmi/writing-submissions/pending/00000000-0000-4000-8000-000000000031'], now)).resolves.toEqual({ scanned: 4, deleted: 1, truncated: false })
    expect(storageService.deleteFile).toHaveBeenCalledTimes(1)
    expect(storageService.deleteFile).toHaveBeenCalledWith('ikmi/writing-submissions/pending/00000000-0000-4000-8000-000000000030', 'raw', 'authenticated')
  })
})

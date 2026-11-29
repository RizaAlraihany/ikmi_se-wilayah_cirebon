jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))
jest.mock('@/core/authorization/guards', () => ({ requirePermission: jest.fn() }))
jest.mock('@/features/cms/access', () => ({ requireCmsUpdate: jest.fn() }))
jest.mock('@/core/security/rate-limiter', () => ({ rateLimit: jest.fn() }))
jest.mock('@/core/storage/file-validator', () => ({ validateImageSignature: jest.fn() }))
jest.mock('@/core/storage/storage-service', () => ({
  cloudinaryFolders: { blog: 'blog' },
  storageService: { uploadImage: jest.fn() },
}))
jest.mock('@/features/blog/services', () => ({ blogService: {} }))

import { uploadPostInlineImageAction } from '@/features/blog/actions'
import { ForbiddenError } from '@/core/errors/custom-errors'

const { requirePermission: mockRequirePermission } = jest.requireMock('@/core/authorization/guards')
const { requireCmsUpdate: mockRequireCmsUpdate } = jest.requireMock('@/features/cms/access')
const { rateLimit: mockRateLimit } = jest.requireMock('@/core/security/rate-limiter')
const { validateImageSignature: mockValidateImageSignature } = jest.requireMock('@/core/storage/file-validator')
const { storageService: { uploadImage: mockUploadImage } } = jest.requireMock('@/core/storage/storage-service')

describe('CMS inline image upload boundary', () => {
  beforeEach(() => {
    mockRequirePermission.mockResolvedValue({ id: 'komdigi-1' })
    mockRequireCmsUpdate.mockResolvedValue({ id: 'komdigi-1', roleId: 'admin_komdigi' })
    mockRateLimit.mockResolvedValue(undefined)
    mockValidateImageSignature.mockResolvedValue({ valid: true })
    mockUploadImage.mockResolvedValue({ secureUrl: 'https://res.cloudinary.com/ikmi/image/upload/cms.png', publicId: 'blog/cms-image' })
  })

  it('requires CMS permission, rate-limits, validates the file, and returns a stable URL', async () => {
    const formData = new FormData()
    formData.append('file', new File(['image'], 'cms.png', { type: 'image/png' }))

    await expect(uploadPostInlineImageAction(formData)).resolves.toEqual({ success: true, url: 'https://res.cloudinary.com/ikmi/image/upload/cms.png', publicId: 'blog/cms-image' })
    expect(mockRequirePermission).toHaveBeenCalledWith('post.create')
    expect(mockRequireCmsUpdate).toHaveBeenCalledWith('komdigi-1')
    expect(mockRateLimit).toHaveBeenCalledWith('cms:post:inline-image:komdigi-1', 60, 3600)
    expect(mockValidateImageSignature).toHaveBeenCalledWith(expect.any(File))
    expect(mockUploadImage).toHaveBeenCalledWith(expect.any(File), 'blog')
  })

  it('does not upload a file that fails signature validation', async () => {
    mockValidateImageSignature.mockResolvedValueOnce({ valid: false, error: 'Signature gambar tidak valid.' })
    const formData = new FormData()
    formData.append('file', new File(['bad'], 'bad.png', { type: 'image/png' }))

    await expect(uploadPostInlineImageAction(formData)).resolves.toEqual({ error: 'Signature gambar tidak valid.' })
    expect(mockUploadImage).not.toHaveBeenCalled()
  })

  it('uses update authority in the edit form and stops denied uploads', async () => {
    const data = new FormData()
    data.append('file', new File(['image'], 'cms.png', { type: 'image/png' }))
    await uploadPostInlineImageAction(data, 'update')
    expect(mockRequirePermission).toHaveBeenCalledWith('post.update')
    expect(mockRequireCmsUpdate).toHaveBeenCalledWith('komdigi-1')
    mockUploadImage.mockClear()
    mockRequirePermission.mockRejectedValueOnce(new ForbiddenError('Denied'))
    expect(await uploadPostInlineImageAction(data, 'update')).toHaveProperty('error')
    expect(mockUploadImage).not.toHaveBeenCalled()
  })

  it('rejects a stale cross-role permission grant before either cover or inline storage upload', async () => {
    const data = new FormData()
    data.append('file', new File(['image'], 'cms.png', { type: 'image/png' }))
    mockRequireCmsUpdate.mockRejectedValue(new ForbiddenError('CMS role required'))

    const { uploadBlogCoverAction } = await import('@/features/blog/actions')
    await expect(uploadBlogCoverAction(data)).resolves.toHaveProperty('error')
    await expect(uploadPostInlineImageAction(data)).resolves.toHaveProperty('error')
    expect(mockUploadImage).not.toHaveBeenCalled()
  })
})

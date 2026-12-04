import { createElement } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PostForm } from '@/app/(dashboard)/admin/cms/posts/create/post-form'
import { uploadBlogCoverAction } from '@/features/blog/actions'

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }))
jest.mock('@/components/ui/editor', () => ({ ArticleEditor: () => null }))
jest.mock('@/features/blog/actions', () => ({
  createPostAction: jest.fn(),
  updatePostAction: jest.fn(),
  uploadBlogCoverAction: jest.fn(),
  uploadPostInlineImageAction: jest.fn(),
}))

import { preparePublicationImage } from '@/core/storage/publication-image-client'

const image = (name: string, size: number, type = 'image/jpeg') =>
  new File([new Uint8Array(size)], name, { type })

describe('publication uploads', () => {
  let width: number
  let height: number
  let canDecode: boolean
  let encoded: Blob
  const createObjectURL = jest.fn(() => 'blob:local-test')
  const revokeObjectURL = jest.fn()
  const drawImage = jest.fn()
  const originalImage = window.Image
  const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')

  beforeEach(() => {
    width = 4000
    height = 2000
    canDecode = true
    encoded = new Blob([new Uint8Array(480 * 1024)], { type: 'image/webp' })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })
    Object.defineProperty(window, 'Image', {
      configurable: true,
      value: class {
        naturalWidth = width
        naturalHeight = height
        onload?: () => void
        onerror?: () => void
        set src(_url: string) { if (canDecode) this.onload?.(); else this.onerror?.() }
      },
    })
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(encoded))
  })

  afterEach(() => {
    Object.defineProperty(window, 'Image', { configurable: true, value: originalImage })
    if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate)
    else Reflect.deleteProperty(URL, 'createObjectURL')
    if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke)
    else Reflect.deleteProperty(URL, 'revokeObjectURL')
  })

  it('resizes and sends a large original as a smaller WebP file', async () => {
    const payload = await preparePublicationImage(image('cover.jpg', 6 * 1024 * 1024))
    const result = payload.get('file') as File
    expect(result.name).toBe('cover.webp')
    expect(result.type).toBe('image/webp')
    expect(result.size).toBe(480 * 1024)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-test')
  })

  it('preserves a small photo without encoding it again', async () => {
    width = 1200
    const original = image('small.jpg', 200 * 1024)
    height = 800
    expect((await preparePublicationImage(original)).get('file')).toBe(original)
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('does not send an oversized unsupported HEIC file without compression', async () => {
    canDecode = false
    await expect(preparePublicationImage(image('large.heic', 6 * 1024 * 1024, 'image/heic')))
      .rejects.toThrow(/tidak dapat dibaca/)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-test')
  })

  it('keeps a small HEIC usable when the browser cannot decode it', async () => {
    canDecode = false
    const original = image('small.heic', 220 * 1024, 'image/heic')
    expect((await preparePublicationImage(original)).get('file')).toBe(original)
  })

  it('rejects the upload if no candidate fits the transport limit', async () => {
    encoded = new Blob([new Uint8Array(5 * 1024 * 1024)], { type: 'image/png' })
    await expect(preparePublicationImage(image('large.jpg', 6 * 1024 * 1024)))
      .rejects.toThrow(/masih terlalu besar/)
  })

  it('uploads the compressed cover from the publication form, then fills its URL', async () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/cover.webp'
    jest.mocked(uploadBlogCoverAction).mockResolvedValueOnce({ success: true, url, publicId: 'cover' })
    const { container } = render(createElement(PostForm, { categories: [{ id: 'cat', name: 'Berita' }] }))
    const cover = container.querySelector<HTMLInputElement>('#featuredImageFile')!
    fireEvent.change(cover, { target: { files: [image('cover.jpg', 6 * 1024 * 1024)] } })
    await waitFor(() => expect(screen.getByLabelText('Featured Image URL')).toHaveValue(url))
    const [payload, mode] = jest.mocked(uploadBlogCoverAction).mock.calls[0]
    expect(mode).toBe('create')
    expect((payload.get('file') as File).type).toBe('image/webp')
    expect((payload.get('file') as File).size).toBe(480 * 1024)
  })

})

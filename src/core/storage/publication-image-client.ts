import { actionPayloadError } from './action-payload'

export class PublicationImageError extends Error {}

const MAX_EDGE = 1600
const TARGET_BYTES = 700 * 1024
const LEGACY_HEIC = /\.(?:heic|heif)$/i
const SUPPORTED_PHOTO = /\.(?:jpe?g|png|webp|heic|heif)$/i

function asPayload(file: File) {
  const data = new FormData()
  data.append('file', file)
  return data
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
}

/** Prepare the publication image before the request reaches the server. */
export async function preparePublicationImage(file: File): Promise<FormData> {
  if (!file.size || !SUPPORTED_PHOTO.test(file.name)) {
    throw new PublicationImageError('Pilih foto JPG, PNG, WebP, atau HEIC yang valid.')
  }

  const original = asPayload(file)
  const fitsTransport = !actionPayloadError(original)
  const url = URL.createObjectURL(file)
  let canvas: HTMLCanvasElement | undefined
  try {
    let image: HTMLImageElement
    try {
      image = await loadImage(url)
    } catch {
      // Keep existing support for small HEIC files on browsers without a decoder.
      if ((LEGACY_HEIC.test(file.name) || /^image\/hei[cf]$/i.test(file.type)) && fitsTransport) return original
      throw new PublicationImageError('Foto tidak dapat dibaca oleh browser. Simpan sebagai JPG, PNG, atau WebP lalu coba lagi.')
    }

    const longest = Math.max(image.naturalWidth, image.naturalHeight)
    if (!longest) throw new PublicationImageError('Dimensi foto tidak valid.')
    if (longest <= MAX_EDGE && file.size <= TARGET_BYTES) return original

    canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) {
      if (fitsTransport) return original
      throw new PublicationImageError('Browser tidak dapat mengompres foto ini. Perkecil foto lalu coba kembali.')
    }

    let best: FormData | undefined
    let bestSize = Infinity
    for (const edge of [1600, 1280, 960, 720]) {
      const scale = Math.min(1, edge / longest)
      const width = Math.max(1, Math.round(image.naturalWidth * scale))
      const height = Math.max(1, Math.round(image.naturalHeight * scale))
      if (best && canvas.width === width && canvas.height === height) continue
      canvas.width = width
      canvas.height = height
      context.drawImage(image, 0, 0, width, height)

      for (const quality of [0.85, 0.75, 0.65]) {
        const blob = await encode(canvas, quality)
        if (!blob?.size || !['image/webp', 'image/png'].includes(blob.type)) continue
        const extension = blob.type === 'image/webp' ? 'webp' : 'png'
        const candidate = asPayload(new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + extension, { type: blob.type }))
        if (actionPayloadError(candidate)) continue
        if (longest <= MAX_EDGE && fitsTransport && blob.size >= file.size) continue
        if (blob.size <= TARGET_BYTES) return candidate
        if (blob.size < bestSize) {
          best = candidate
          bestSize = blob.size
        }
      }
    }

    if (best) return best
    if (fitsTransport) return original
    throw new PublicationImageError('Foto masih terlalu besar setelah dikompres. Perkecil foto lalu coba kembali.')
  } finally {
    URL.revokeObjectURL(url)
    if (canvas) canvas.width = canvas.height = 0
  }
}

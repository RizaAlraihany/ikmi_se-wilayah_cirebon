import {
  normalizeEmptyBloggerCaptionImages,
  provideLegacyImageAltText,
  suppressLeadingDuplicateCoverImage,
  suppressLeadingDuplicateTitleH1,
} from '@/app/(public)/_components/article-renderer'

describe('ArticleRenderer leading-title normalization', () => {
  const title = 'Peran Mahasiswa dalam Menjaga Budaya Indramayu'

  it('removes only a first meaningful H1 that repeats the page title', () => {
    expect(suppressLeadingDuplicateTitleH1(`<!-- imported --><h1>  PERAN Mahasiswa dalam menjaga budaya Indramayu </h1><p>Isi artikel.</p>`, title))
      .toBe('<p>Isi artikel.</p>')
  })

  it('keeps a leading H2/H3 and a later matching H1 intact', () => {
    expect(suppressLeadingDuplicateTitleH1(`<h2>${title}</h2><p>Isi artikel.</p>`, title))
      .toBe(`<h2>${title}</h2><p>Isi artikel.</p>`)
    expect(suppressLeadingDuplicateTitleH1(`<p>Pembuka.</p><h1>${title}</h1>`, title))
      .toBe(`<p>Pembuka.</p><h1>${title}</h1>`)
  })

  it('keeps a different leading H1 intact', () => {
    expect(suppressLeadingDuplicateTitleH1('<h1>Subjudul penting</h1><p>Isi artikel.</p>', title))
      .toBe('<h1>Subjudul penting</h1><p>Isi artikel.</p>')
  })
})

describe('ArticleRenderer cover-image normalization', () => {
  it('removes a duplicated Blogger cover image but keeps later images', () => {
    const cover = 'https://blogger.googleusercontent.com/img/b/post/s1600/foto-utama.jpg'
    const content = `<div class="separator"><a href="${cover}"><img src="https://blogger.googleusercontent.com/img/b/post/w320-h240/foto-utama.jpg"></a></div><p>Isi artikel.</p><img src="https://blogger.googleusercontent.com/img/b/post/s320/foto-kedua.jpg">`

    expect(suppressLeadingDuplicateCoverImage(content, cover))
      .toBe('<p>Isi artikel.</p><img src="https://blogger.googleusercontent.com/img/b/post/s320/foto-kedua.jpg">')
  })

  it('keeps the first image when it is not the cover image', () => {
    const content = '<p>Pembuka.</p><img src="https://example.com/foto-isi.jpg">'

    expect(suppressLeadingDuplicateCoverImage(content, 'https://example.com/foto-cover.jpg'))
      .toBe(content)
  })
})

describe('ArticleRenderer legacy image descriptions', () => {
  it('adds an escaped fallback description to legacy images without alt text', () => {
    expect(provideLegacyImageAltText('<img src="/legacy.jpg"><img src="/empty.jpg" alt="">', 'Tulisan & "Gagasan"'))
      .toBe('<img src="/legacy.jpg" alt="Gambar dalam artikel: Tulisan &amp; &quot;Gagasan&quot;"><img src="/empty.jpg" alt="Gambar dalam artikel: Tulisan &amp; &quot;Gagasan&quot;">')
  })

  it('preserves descriptions authored by the current editor', () => {
    expect(provideLegacyImageAltText('<img src="/current.jpg" alt="Suasana diskusi mahasiswa">', 'Judul artikel'))
      .toBe('<img src="/current.jpg" alt="Suasana diskusi mahasiswa">')
  })
})

describe('ArticleRenderer empty Blogger image captions', () => {
  it('turns an empty-image Blogger table with a URL caption into a readable source link', () => {
    const content = '<table class="tr-caption-container"><tbody><tr><td><a href="https://blogger.googleusercontent.com/photo/s280/image.jpg"></a></td></tr><tr><td class="tr-caption"><span>https://id.m.wikibooks.org/wiki/Berkas:Amor.jpg</span></td></tr></tbody></table>'

    expect(normalizeEmptyBloggerCaptionImages(content))
      .toBe('<figure class="article-figure"><figcaption class="article-figure-caption">Sumber gambar: <a href="https://id.m.wikibooks.org/wiki/Berkas:Amor.jpg" rel="nofollow noreferrer">Wikibooks</a></figcaption></figure>')
  })

  it('preserves non-empty Blogger images and does not link non-HTTP captions', () => {
    const imageTable = '<table class="tr-caption-container"><tr><td><a href="https://example.com/photo"><img src="https://example.com/photo" alt="Foto diskusi"></a></td></tr><tr><td class="tr-caption">Sumber: komunitas</td></tr></table>'
    const unsafeCaption = '<table class="tr-caption-container"><tr><td><a href="https://example.com/photo"></a></td></tr><tr><td class="tr-caption">javascript:alert(1)</td></tr></table>'

    expect(normalizeEmptyBloggerCaptionImages(imageTable)).toBe(imageTable)
    expect(normalizeEmptyBloggerCaptionImages(unsafeCaption)).toBe(unsafeCaption)
  })
})

import { derivePublicationExcerpt, getPublicationExcerpt } from '../publication-excerpt'

describe('publication excerpt quality', () => {
  const title = 'Cinta adalah akar dari segala disensus'
  const content = [
    '<p>Oleh Najmudin Khoerul Amal</p>',
    '<p>https://example.com/foto-artikel.jpg</p>',
    '<p>Sekitar tahun 2021, refleksi mengenai cinta dan permasalahannya membuka pembahasan utama artikel ini.</p>',
    '<p>Paragraf berikutnya menjelaskan gagasan cinta secara lebih rinci.</p>',
  ].join('')

  it('derives the teaser from the first meaningful body paragraph', () => {
    expect(derivePublicationExcerpt(content, title))
      .toBe('Sekitar tahun 2021, refleksi mengenai cinta dan permasalahannya membuka pembahasan utama artikel ini.')
  })

  it('replaces legacy byline and URL excerpts with readable body text', () => {
    expect(getPublicationExcerpt('Oleh Najmudin Khoerul Amal https://example.com/foto.jpg Sekitar tahun 2021...', content, title))
      .toBe('Sekitar tahun 2021, refleksi mengenai cinta dan permasalahannya membuka pembahasan utama artikel ini.')
  })

  it('replaces title-repeating excerpts but preserves a curated editorial excerpt', () => {
    expect(getPublicationExcerpt('Cinta adalah akar dari segala disensus merupakan tulisan reflektif tentang gagasan cinta.', content, title))
      .toBe('Sekitar tahun 2021, refleksi mengenai cinta dan permasalahannya membuka pembahasan utama artikel ini.')
    expect(getPublicationExcerpt('Sebuah esai tentang makna cinta dan perubahan sosial.', content, title))
      .toBe('Sebuah esai tentang makna cinta dan perubahan sosial.')
  })
})

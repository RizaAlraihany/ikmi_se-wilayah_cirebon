import { normalizeAboutExtendedContent } from '@/features/web-config/content-contract'

describe('about extended CMS content', () => {
  it('normalizes the five editable timeline slots and legacy media shape', () => {
    const result = normalizeAboutExtendedContent({
      media: {
        cabinetImageUrl: 'https://res.cloudinary.com/example/image/upload/cabinet.jpg',
        historyImages: [
          'https://res.cloudinary.com/example/image/upload/history-1.jpg',
          '',
        ],
      },
      historySteps: [{ meta: '2024', title: 'Regenerasi baru' }],
    })

    expect(result.cabinetImageUrl).toContain('cabinet.jpg')
    expect(result.historyImages).toHaveLength(5)
    expect(result.historyImages[0]).toContain('history-1.jpg')
    expect(result.historySteps).toHaveLength(5)
    expect(result.historySteps[0]).toEqual({ meta: '2024', title: 'Regenerasi baru' })
  })

  it('does not accept unsafe media URLs at the write boundary', () => {
    const normalized = normalizeAboutExtendedContent({
      media: { cabinetImageUrl: 'javascript:alert(1)', historyImages: [] },
      historySteps: [],
    })

    expect(normalized.cabinetImageUrl).not.toContain('javascript:')
  })
})

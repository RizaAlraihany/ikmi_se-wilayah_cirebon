import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ArticleActionButtons } from '@/app/(public)/publikasi/article-share-button'

const canonicalUrl = 'https://ikmicirebon.web.id/publikasi/uji-suka'

describe('article actions', () => {
  beforeEach(() => window.localStorage.clear())

  it('toggles and restores a per-article like independently from bookmark', async () => {
    const user = userEvent.setup()
    const view = render(<ArticleActionButtons title="Artikel" canonicalUrl={canonicalUrl} />)
    await user.click(screen.getByRole('button', { name: 'Suka artikel' }))
    expect(screen.getByRole('button', { name: 'Suka artikel' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Bookmark artikel' })).toHaveAttribute('aria-pressed', 'false')

    view.unmount()
    render(<ArticleActionButtons title="Artikel" canonicalUrl={canonicalUrl} />)
    expect(screen.getByRole('button', { name: 'Suka artikel' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Suka artikel' }))
    expect(window.localStorage.getItem('ikmi-liked-article:/publikasi/uji-suka')).toBeNull()
  })

  it('shares the canonical article URL rather than the current address', async () => {
    const user = userEvent.setup()
    const share = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    try {
      render(<ArticleActionButtons title="Artikel" canonicalUrl={canonicalUrl} />)
      await user.click(screen.getByRole('button', { name: 'Bagikan artikel' }))
      expect(share).toHaveBeenCalledWith({ title: 'Artikel', url: canonicalUrl })
    } finally {
      Reflect.deleteProperty(navigator, 'share')
    }
  })
})

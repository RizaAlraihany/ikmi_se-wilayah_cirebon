import { act, render, screen } from '@testing-library/react'
import { PublicationReadCount } from '@/app/(public)/publikasi/publication-read-count'
import { recordPublicationRead } from '@/features/blog/publication-read-action'

jest.mock('@/features/blog/publication-read-action', () => ({ recordPublicationRead: jest.fn() }))

describe('publication read indicator', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.clearAllMocks()
    window.sessionStorage.clear()
  })
  afterEach(() => jest.useRealTimers())

  it('counts a visible reading once per browser tab session', async () => {
    jest.mocked(recordPublicationRead).mockResolvedValueOnce(19)
    const view = render(<PublicationReadCount slug="uji-baca" initialCount={18} />)
    expect(screen.getByText(/18 kali dibaca/)).toBeInTheDocument()
    act(() => { jest.advanceTimersByTime(2500) })
    expect(recordPublicationRead).not.toHaveBeenCalled()
    await act(async () => { jest.advanceTimersByTime(500) })
    expect(screen.getByText(/19 kali dibaca/)).toBeInTheDocument()
    expect(recordPublicationRead).toHaveBeenCalledWith('uji-baca')
    view.unmount()
    render(<PublicationReadCount slug="uji-baca" initialCount={19} />)
    await act(async () => { jest.advanceTimersByTime(3000) })
    expect(recordPublicationRead).toHaveBeenCalledTimes(1)
  })

  it('stays hidden and does not record a read while the counter is unavailable', async () => {
    render(<PublicationReadCount slug="belum-ada-tabel" initialCount={null} />)
    await act(async () => { jest.advanceTimersByTime(3000) })
    expect(screen.queryByText(/kali dibaca/)).not.toBeInTheDocument()
    expect(recordPublicationRead).not.toHaveBeenCalled()
  })
})

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WritingReviewActions } from '@/app/(dashboard)/admin/kirim-tulisan/writing-review-actions'

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }))
jest.mock('@/features/kirim-tulisan/actions', () => ({
  createArticleDraftFromKaryaTulisAction: jest.fn(),
  requestKaryaTulisRevisionAction: jest.fn(),
  setKaryaTulisReviewStatusAction: jest.fn(),
}))

const setKaryaTulisReviewStatusAction = jest.requireMock('@/features/kirim-tulisan/actions').setKaryaTulisReviewStatusAction as jest.Mock

describe('WritingReviewActions rejection flow', () => {
  beforeEach(() => setKaryaTulisReviewStatusAction.mockReset().mockResolvedValue({ success: true }))

  it('requires an internal reason and submits it with the rejection', async () => {
    const user = userEvent.setup()
    render(<WritingReviewActions id="submission-1" status="UNDER_REVIEW" />)

    await user.click(screen.getByRole('button', { name: 'Tolak' }))
    expect(screen.getByRole('dialog', { name: 'Tolak kiriman tulisan' })).toBeInTheDocument()
    expect(screen.getByText('Alasan ini disimpan sebagai catatan internal dan tidak dikirim otomatis kepada penulis.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tolak Kiriman' }))
    expect(setKaryaTulisReviewStatusAction).not.toHaveBeenCalled()

    expect(screen.getByText('Alasan penolakan')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox'), 'Naskah tidak sesuai fokus rubrik.')
    await user.click(screen.getByRole('button', { name: 'Tolak Kiriman' }))

    await waitFor(() => expect(setKaryaTulisReviewStatusAction).toHaveBeenCalledWith('submission-1', 'REJECTED', 'Naskah tidak sesuai fokus rubrik.'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tolak kiriman tulisan' })).not.toBeInTheDocument())
  })
})

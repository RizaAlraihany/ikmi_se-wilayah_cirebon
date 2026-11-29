import { render, screen } from '@testing-library/react'
import { redirect } from 'next/navigation'
import JoinSuccessPage from '@/app/(public)/gabung/success/page'
import { registrationQueries } from '@/features/registration/queries'
import { createRegistrationReceiptProof } from '@/features/registration/receipt-proof'
import { env } from '@/core/config/env'

jest.mock('next/navigation', () => ({
  redirect: jest.fn(),
}))

jest.mock('@/features/registration/queries', () => ({
  registrationQueries: {
    getPublicReceipt: jest.fn(),
  },
}))

jest.mock('@/app/(public)/gabung/success/success-token-cleanup', () => ({
  RegistrationSuccessTokenCleanup: () => <span data-testid="token-cleanup" />,
}))

describe('JoinSuccessPage', () => {
  beforeEach(() => jest.clearAllMocks())

  it('shows a receipt only when the reference exists in storage', async () => {
    jest.mocked(registrationQueries.getPublicReceipt).mockResolvedValueOnce({ registrationNumber: 'REG-2026-0007' } as never)

    const proof = createRegistrationReceiptProof('REG-2026-0007', env.AUTH_SECRET)
    render(await JoinSuccessPage({ searchParams: Promise.resolve({ req: 'REG-2026-0007', proof }) }))

    expect(await screen.findByText('Tersimpan di sistem')).toBeInTheDocument()
    expect(screen.getByText('REG-2026-0007')).toBeInTheDocument()
    expect(screen.getByTestId('token-cleanup')).toBeInTheDocument()
    expect(registrationQueries.getPublicReceipt).toHaveBeenCalledWith('REG-2026-0007')
  })

  it.each([
    ['missing reference', null],
    ['database verification error', new Error('database unavailable')],
  ])('does not show false success for %s', async (_scenario, result) => {
    if (result instanceof Error) {
      jest.mocked(registrationQueries.getPublicReceipt).mockRejectedValueOnce(result)
    } else {
      jest.mocked(registrationQueries.getPublicReceipt).mockResolvedValueOnce(null)
    }

    const proof = createRegistrationReceiptProof('REG-2026-0007', env.AUTH_SECRET)
    render(await JoinSuccessPage({ searchParams: Promise.resolve({ req: 'REG-2026-0007', proof }) }))

    expect(await screen.findByText('Data belum dapat dipastikan tersimpan')).toBeInTheDocument()
    expect(screen.queryByText('Tersimpan di sistem')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Kembali ke Formulir/i })).toHaveAttribute('href', '/gabung')
    expect(screen.queryByTestId('token-cleanup')).not.toBeInTheDocument()
  })

  it('redirects a guessed reference without its signed receipt proof before querying storage', async () => {
    jest.mocked(redirect).mockImplementationOnce((() => { throw new Error('NEXT_REDIRECT') }) as never)
    await expect(JoinSuccessPage({ searchParams: Promise.resolve({ req: 'REG-2026-0007', proof: '0'.repeat(64) }) })).rejects.toThrow('NEXT_REDIRECT')
    expect(registrationQueries.getPublicReceipt).not.toHaveBeenCalled()
  })
})

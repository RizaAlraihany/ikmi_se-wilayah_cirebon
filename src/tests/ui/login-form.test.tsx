import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginForm } from '@/app/(auth)/login/login-form'
import { loginAction } from '@/features/auth/actions'

jest.mock('@/features/auth/actions', () => ({
  loginAction: jest.fn(),
}))

describe('LoginForm', () => {
  beforeEach(() => jest.clearAllMocks())

  it('keeps credentials and callback destination after a network failure so the user can retry', async () => {
    jest.mocked(loginAction)
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce({ error: 'Email atau password salah.' } as never)
    render(<LoginForm callbackUrl="/admin/campaign/pages" />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secure-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/koneksi terputus/i)
    expect(screen.getByLabelText('Email')).toHaveValue('admin@example.test')
    expect(screen.getByLabelText('Password')).toHaveValue('secure-password')
    expect(screen.getByRole('button', { name: 'Masuk' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }))

    await waitFor(() => expect(loginAction).toHaveBeenCalledTimes(2))
    expect(jest.mocked(loginAction).mock.calls[0]).toEqual([
      { email: 'admin@example.test', password: 'secure-password' },
      '/admin/campaign/pages',
    ])
    expect(jest.mocked(loginAction).mock.calls[1]).toEqual(jest.mocked(loginAction).mock.calls[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau password salah.')
  })
})

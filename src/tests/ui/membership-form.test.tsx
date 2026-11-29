import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RegisterForm } from '@/app/(public)/gabung/register-form'
import { submitRegistrationAction } from '@/features/registration/actions'

const mockPush = jest.fn()
const originalSessionStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'sessionStorage')

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

jest.mock('@/features/registration/actions', () => ({
  submitRegistrationAction: jest.fn(),
}))

function fillValidRegistrationForm() {
  fireEvent.change(screen.getByLabelText(/Nama lengkap/i), { target: { value: 'Nadia Indriyani' } })
  fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'nadia@example.test' } })
  fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), { target: { value: '081234567890' } })
  fireEvent.change(screen.getByLabelText(/Kampus \/ institusi/i), { target: { value: 'Universitas Cirebon' } })
  fireEvent.change(screen.getByLabelText(/Program studi/i), { target: { value: 'Teknik Informatika' } })
  fireEvent.change(screen.getByLabelText(/^Semester/i), { target: { value: '3' } })
  fireEvent.change(screen.getByLabelText(/Tahun masuk/i), { target: { value: '2025' } })
  fireEvent.change(screen.getByLabelText(/Kecamatan asal/i), { target: { value: 'Jatibarang' } })
  fireEvent.change(screen.getByLabelText(/Desa \/ kelurahan/i), { target: { value: 'Jatibarang Baru' } })
  fireEvent.change(screen.getByLabelText(/Alamat domisili/i), { target: { value: 'Jalan Perjuangan nomor 10, Cirebon' } })
  fireEvent.change(screen.getByLabelText(/Alasan ingin bergabung/i), { target: { value: 'Saya ingin belajar dan berkontribusi bersama IKMI Cirebon.' } })
  fireEvent.click(screen.getByRole('checkbox'))
}

describe('RegisterForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    window.sessionStorage.clear()
  })

  it('uses joining language and exposes every required field with visible labels', () => {
    render(<RegisterForm />)

    expect(screen.getByRole('button', { name: /Kirim Data Bergabung/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Daftar/i })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Nama lengkap/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Nomor WhatsApp/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Kampus \/ institusi/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Alasan ingin bergabung/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Bidang yang diminati/i)).not.toBeInTheDocument()
  })

  it('limits village choices to the selected Indramayu district', () => {
    render(<RegisterForm />)

    fireEvent.change(screen.getByLabelText(/Kecamatan asal/i), { target: { value: 'Jatibarang' } })

    expect(screen.getByRole('option', { name: 'Jatibarang Baru' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Haurkolot' })).not.toBeInTheDocument()
  })

  it('submits valid data and routes to the reference page', async () => {
    jest.mocked(submitRegistrationAction).mockResolvedValueOnce({
      success: true,
      registrationNumber: 'REG-2026-0007',
      receiptProof: 'proof-0007',
    })
    render(<RegisterForm />)
    fillValidRegistrationForm()
    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))

    await waitFor(() => expect(submitRegistrationAction).toHaveBeenCalledWith(expect.objectContaining({
      fullName: 'Nadia Indriyani',
      email: 'nadia@example.test',
      semester: '3',
      entryYear: 2025,
      consent: true,
    }), expect.stringMatching(/^[0-9a-f-]{36}$/i)))
    expect(mockPush).toHaveBeenCalledWith('/gabung/success?req=REG-2026-0007&proof=proof-0007')
  })

  it('focuses invalid fields in visible order and describes their errors', async () => {
    render(<RegisterForm />)
    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))

    await screen.findByText('Nama lengkap minimal 3 karakter')
    await waitFor(() => expect(screen.getByLabelText(/Nama lengkap/i)).toHaveFocus())
    expect(screen.getByLabelText(/Nama lengkap/i)).toHaveAccessibleDescription('Nama lengkap minimal 3 karakter')
    expect(screen.getByLabelText(/Tahun masuk/i)).toHaveAccessibleDescription('Tahun masuk harus antara 1990 dan 2100')

    fireEvent.change(screen.getByLabelText(/Nama lengkap/i), { target: { value: 'Nadia Indriyani' } })
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'nadia@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))

    await waitFor(() => expect(screen.getByLabelText(/Nomor WhatsApp/i)).toHaveFocus())
    expect(submitRegistrationAction).not.toHaveBeenCalled()
  })

  it('focuses the consent checkbox and associates its error when only consent is missing', async () => {
    render(<RegisterForm />)
    fillValidRegistrationForm()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))

    await screen.findByText('Setujui penggunaan data untuk melanjutkan pendaftaran')
    expect(screen.getByRole('checkbox')).toHaveFocus()
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription('Setujui penggunaan data untuk melanjutkan pendaftaran')
    expect(submitRegistrationAction).not.toHaveBeenCalled()
  })

  afterEach(() => {
    if (originalSessionStorageDescriptor) {
      Object.defineProperty(window, 'sessionStorage', originalSessionStorageDescriptor)
    }
  })

  it('keeps the same retry token and entered data after an uncertain network failure', async () => {
    jest.mocked(submitRegistrationAction)
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce({ success: true, registrationNumber: 'REG-2026-0008', receiptProof: 'proof-0008' })
    render(<RegisterForm />)
    fillValidRegistrationForm()

    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))
    const errorMessage = await screen.findByRole('alert')
    expect(errorMessage).toHaveTextContent(/koneksi terputus/i)
    expect(errorMessage).toHaveTextContent(/tidak membuat data ganda/i)
    expect(screen.getByLabelText(/Nama lengkap/i)).toHaveValue('Nadia Indriyani')
    expect(mockPush).not.toHaveBeenCalled()

    const firstToken = jest.mocked(submitRegistrationAction).mock.calls[0][1]
    expect(window.sessionStorage.getItem('ikmi:registration-submit-token')).toBe(firstToken)

    fireEvent.click(screen.getByRole('button', { name: /Kirim Data Bergabung/i }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/gabung/success?req=REG-2026-0008&proof=proof-0008'))
    expect(jest.mocked(submitRegistrationAction).mock.calls[1][1]).toBe(firstToken)
    expect(jest.mocked(submitRegistrationAction).mock.calls[1][0]).toMatchObject({ fullName: 'Nadia Indriyani' })
  })

  it('keeps the form usable and warns when browser session storage is blocked', async () => {
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() { throw new DOMException('Storage is blocked', 'SecurityError') },
    })
    render(<RegisterForm />)

    expect(await screen.findByRole('status')).toHaveTextContent(/jangan muat ulang halaman/i)
    expect(screen.getByRole('button', { name: /Kirim Data Bergabung/i })).toBeEnabled()
  })
})

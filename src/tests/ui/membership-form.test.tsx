import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RegisterForm } from '@/app/(public)/gabung/register-form'
import { suggestRegistrationEntryYear } from '@/features/registration/entry-year'
import { submitRegistrationAction } from '@/features/registration/actions'

const mockPush = jest.fn()
const originalSessionStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'sessionStorage')

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

jest.mock('@/features/registration/actions', () => ({
  submitRegistrationAction: jest.fn(),
}))

function fillIdentity() {
  fireEvent.change(screen.getByLabelText(/Nama lengkap/i), { target: { value: 'Nadia Indriyani' } })
  fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'nadia@example.test' } })
  fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), { target: { value: '081234567890' } })
}

async function goToEducation() {
  fillIdentity()
  fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))
  await screen.findByRole('heading', { name: 'Pendidikan dan domisili' })
}

async function fillValidRegistrationForm() {
  await goToEducation()
  fireEvent.change(screen.getByLabelText(/Kampus \/ institusi/i), { target: { value: 'Universitas Cirebon' } })
  fireEvent.change(screen.getByLabelText(/Program studi/i), { target: { value: 'Teknik Informatika' } })
  fireEvent.change(screen.getByLabelText(/^Semester/i), { target: { value: '3' } })
  fireEvent.change(screen.getByLabelText(/Tahun masuk/i), { target: { value: '2025' } })
  fireEvent.change(screen.getByLabelText(/Kecamatan asal/i), { target: { value: 'Jatibarang' } })
  fireEvent.change(screen.getByLabelText(/Desa \/ kelurahan/i), { target: { value: 'Jatibarang Baru' } })
  fireEvent.change(screen.getByLabelText(/Alamat domisili/i), { target: { value: 'Jalan Perjuangan nomor 10, Cirebon' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))
  await screen.findByRole('heading', { name: 'Cerita singkat Anda' })
  fireEvent.change(screen.getByLabelText(/Alasan ingin bergabung/i), { target: { value: 'Saya ingin belajar dan berkontribusi bersama IKMI Cirebon.' } })
  fireEvent.click(screen.getByRole('checkbox'))
}

describe('RegisterForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    window.sessionStorage.clear()
  })

  it('shows one stage at a time and keeps entered data when going back', async () => {
    render(<RegisterForm />)

    expect(screen.getByRole('heading', { name: 'Data utama' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Pendidikan dan domisili' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Cerita singkat Anda' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Kirim Data Bergabung/i })).not.toBeInTheDocument()
    await goToEducation()
    fireEvent.change(screen.getByLabelText(/Kampus \/ institusi/i), { target: { value: 'Universitas Cirebon' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))
    await screen.findByText('Tahun masuk harus antara 1990 dan 2100')
    expect(screen.getByRole('heading', { name: 'Pendidikan dan domisili' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(screen.getByLabelText(/Nama lengkap/i)).toHaveValue('Nadia Indriyani')
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))
    await screen.findByRole('heading', { name: 'Pendidikan dan domisili' })
    expect(screen.getByLabelText(/Kampus \/ institusi/i)).toHaveValue('Universitas Cirebon')
    expect(submitRegistrationAction).not.toHaveBeenCalled()
  })

  it('suggests the entry year from the semester and allows correction or manual entry', async () => {
    render(<RegisterForm />)
    await goToEducation()
    const semester = screen.getByLabelText(/^Semester/i)
    const year = screen.getByLabelText(/Tahun masuk/i)
    fireEvent.change(semester, { target: { value: '3' } })
    expect(year).toHaveValue(suggestRegistrationEntryYear('3'))
    fireEvent.change(year, { target: { value: '2020' } })
    expect(year).toHaveValue(2020)
    fireEvent.change(semester, { target: { value: 'Lainnya' } })
    expect(year).toHaveValue(null)
  })

  it('limits village choices to the selected Indramayu district', async () => {
    render(<RegisterForm />)
    await goToEducation()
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
    await fillValidRegistrationForm()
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
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))

    await screen.findByText('Nama lengkap minimal 3 karakter')
    await waitFor(() => expect(screen.getByLabelText(/Nama lengkap/i)).toHaveFocus())
    expect(screen.getByLabelText(/Nama lengkap/i)).toHaveAccessibleDescription('Nama lengkap minimal 3 karakter')

    fireEvent.change(screen.getByLabelText(/Nama lengkap/i), { target: { value: 'Nadia Indriyani' } })
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'nadia@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }))

    await waitFor(() => expect(screen.getByLabelText(/Nomor WhatsApp/i)).toHaveFocus())
    expect(submitRegistrationAction).not.toHaveBeenCalled()
  })

  it('focuses the consent checkbox and associates its error when only consent is missing', async () => {
    render(<RegisterForm />)
    await fillValidRegistrationForm()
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
    await fillValidRegistrationForm()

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
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeEnabled()
  })
})

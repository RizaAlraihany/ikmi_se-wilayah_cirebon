import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AssignStructureForm } from '@/app/(dashboard)/admin/organization/structure/assign-structure-form'
import { assignStructureAction } from '@/features/structure/actions'

const mockRefresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
jest.mock('@/features/structure/actions', () => ({ assignStructureAction: jest.fn() }))

const props = {
  periodId: 'p1',
  periodName: '2026-2027',
  people: [{ id: 'm1', name: 'Nadia' }, { id: 'm2', name: 'Andi' }],
  departments: [{ id: 'bph', name: 'BPH' }, { id: 'kom', name: 'Komdigi' }],
  positions: [{ id: 'ketua', name: 'Ketua Umum', departmentId: 'bph' }, { id: 'anggota', name: 'Anggota Komdigi', departmentId: 'kom' }],
}

describe('add an officer', () => {
  beforeEach(() => jest.clearAllMocks())

  it('guides the user through selecting a person and role before saving without asking for an order', async () => {
    const user = userEvent.setup()
    jest.mocked(assignStructureAction).mockResolvedValue({ success: true, message: 'Berhasil' })
    render(<AssignStructureForm {...props} />)
    await user.click(screen.getByRole('button', { name: 'Tambah Pengurus' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('button', { name: 'Lanjut' })).toBeDisabled()
    await user.type(dialog.getByRole('searchbox', { name: 'Cari nama' }), 'nad')
    expect(dialog.queryByRole('option', { name: 'Andi' })).not.toBeInTheDocument()
    await user.selectOptions(dialog.getByLabelText(/^Anggota/), 'm1')
    await user.click(dialog.getByRole('button', { name: 'Lanjut' }))
    const position = dialog.getByLabelText(/^Jabatan/)
    expect(position).toBeDisabled()
    await user.selectOptions(dialog.getByLabelText(/^Unit atau departemen/), 'bph')
    await user.selectOptions(position, 'ketua')
    await user.selectOptions(dialog.getByLabelText(/^Unit atau departemen/), 'kom')
    expect(dialog.getByRole('button', { name: 'Lanjut' })).toBeDisabled()
    await user.selectOptions(position, 'anggota')
    await user.click(dialog.getByRole('button', { name: 'Lanjut' }))
    expect(dialog.getByRole('heading', { name: 'Periksa dan simpan' })).toHaveFocus()
    expect(dialog.queryByLabelText(/urutan tampil/i)).not.toBeInTheDocument()
    expect(dialog.getByText('Nadia')).toBeInTheDocument()
    expect(assignStructureAction).not.toHaveBeenCalled()
    await user.click(dialog.getByRole('button', { name: 'Simpan Pengurus' }))
    expect(assignStructureAction).toHaveBeenCalledWith('p1', { personId: 'm1', personType: 'MEMBER', departmentId: 'kom', positionId: 'anggota', sortOrder: 0 })
    expect(await screen.findByRole('status')).toHaveTextContent('Nadia ditambahkan sebagai Anggota Komdigi')
    expect(mockRefresh).toHaveBeenCalled()
  })
})

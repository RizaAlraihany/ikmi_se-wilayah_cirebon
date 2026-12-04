import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DepartmentGrid } from '@/app/(public)/struktur/department-grid'

describe('Structure dialog keyboard navigation', () => {
  it('orders BPH and department dialogs by their own role hierarchies instead of by name', async () => {
    const user = userEvent.setup()
    const member = (name: string, positionName: string) => ({ id: name, name, positionName, unitName: '' })
    const bph = [
      member('Andi', 'Bendahara Umum II'),
      member('Budi', 'Sekretaris Umum II'),
      member('Yuli', 'Bendahara Umum I'),
      member('Zaki', 'Sekretaris Umum I'),
      member('Citra', 'Wakil Ketua Umum'),
      member('Dini', 'Ketua Umum'),
    ]
    const dept = [
      member('Andi', 'Anggota Departemen Komdigi'),
      member('Budi', 'Sekretaris Departemen Komdigi'),
      member('Zaki', 'Ketua Departemen Komdigi'),
    ]
    const unit = (id: string, name: string, users: typeof bph) => ({ id, name, code: id, users, memberCount: users.length, description: name })
    render(<DepartmentGrid leadDepartment={unit('bph', 'BPH', bph)} departments={[unit('komdigi', 'Komdigi', dept)]} />)
    await user.click(screen.getByRole('button', { name: 'Lihat pengurus BPH' }))
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Dini', 'Citra', 'Zaki', 'Budi', 'Yuli', 'Andi'])
    await user.click(screen.getByRole('button', { name: 'Tutup detail departemen' }))
    await user.click(screen.getByRole('button', { name: 'Lihat pengurus Komdigi' }))
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Zaki', 'Budi', 'Andi'])
  })

  it('keeps Tab inside the open dialog and restores focus on Escape', async () => {
    const user = userEvent.setup()
    render(<><a href="#outside">Di luar dialog</a><DepartmentGrid leadDepartment={null} departments={[{ id: 'unit', code: 'KOMDIGI', name: 'Komdigi', description: 'Departemen', memberCount: 0, users: [] }]} /></>)
    const trigger = screen.getByRole('button', { name: 'Lihat pengurus Komdigi' })
    await user.click(trigger)
    const close = screen.getByRole('button', { name: 'Tutup detail departemen' })
    expect(close).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab({ shift: true })
    expect(close).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

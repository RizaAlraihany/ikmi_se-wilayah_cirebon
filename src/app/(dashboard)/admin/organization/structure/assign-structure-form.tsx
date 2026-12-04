'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { assignStructureAction } from '@/features/structure/actions'

interface AssignStructureFormProps {
  periodId: string
  periodName?: string
  departments: Array<{ id: string; name: string }>
  positions: Array<{ id: string; name: string; departmentId: string | null }>
  people: Array<{ id: string; name: string }>
}

const steps = ['Pilih anggota', 'Pilih unit dan jabatan', 'Periksa dan simpan'] as const

export function AssignStructureForm({ periodId, periodName, departments, positions, people }: AssignStructureFormProps) {
  const router = useRouter()
  const heading = useRef<HTMLHeadingElement>(null)
  const busy = useRef(false)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [personId, setPersonId] = useState('')
  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [positionId, setPositionId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const selectedPerson = people.find((person) => person.id === personId)
  const selectedDepartment = departments.find((department) => department.id === departmentId)
  const availablePositions = positions.filter((position) => position.departmentId === departmentId)
  const selectedPosition = availablePositions.find((position) => position.id === positionId)
  const filter = search.trim().toLocaleLowerCase('id-ID')
  const matchingPeople = people.filter((person) => person.id === personId || person.name.toLocaleLowerCase('id-ID').includes(filter))
  const blocked = !people.length ? 'Belum ada anggota aktif. Aktifkan anggota terlebih dahulu.'
    : !departments.length ? 'Belum ada unit aktif yang dapat Anda kelola.'
      : !positions.length ? 'Belum ada jabatan yang dapat dipilih pada periode aktif.' : ''
  const nextDisabled = step === 0 ? !selectedPerson : !selectedDepartment || !selectedPosition

  const onOpenChange = useCallback((value: boolean) => {
    if (!busy.current) setOpen(value)
  }, [])

  useEffect(() => {
    if (open && step > 0) heading.current?.focus()
  }, [step, open])

  function moveTo(next: number) {
    setError('')
    setStep(next)
    if (next === 0) requestAnimationFrame(() => heading.current?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || blocked) return
    if (step < 2) {
      if (!nextDisabled) moveTo(step + 1)
      return
    }
    if (!selectedPerson || !selectedDepartment || !selectedPosition) {
      moveTo(!selectedPerson ? 0 : 1)
      return
    }

    busy.current = true
    setSaving(true)
    setError('')
    try {
      const result = await assignStructureAction(periodId, { personType: 'MEMBER', personId, departmentId, positionId, sortOrder: 0 })
      if (!result.success) {
        setError(result.message || 'Pengurus belum dapat disimpan. Coba lagi.')
        return
      }
      setSuccess(selectedPerson.name + ' ditambahkan sebagai ' + selectedPosition.name + '.')
      setOpen(false)
      setStep(0)
      setPersonId('')
      setDepartmentId('')
      setPositionId('')
      setSearch('')
      router.refresh()
    } catch {
      setError('Pengurus belum dapat disimpan. Coba lagi.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button disabled={Boolean(blocked)} onClick={() => { setSuccess(''); setError(''); setOpen(true) }}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Tambah Pengurus
      </Button>
      {blocked ? <p className="max-w-xs text-sm text-text-secondary">{blocked}</p> : null}
      {success ? <p className="text-sm text-success" role="status">{success}</p> : null}

      <Sheet open={open} onOpenChange={onOpenChange} title="Tambah Pengurus" description={periodName ? 'Periode aktif: ' + periodName : 'Periode aktif'}>
        <form onSubmit={submit} className="space-y-5">
          <ol aria-label="Langkah tambah pengurus" className="grid grid-cols-3 gap-2 text-xs">
            {steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined} className={index === step ? 'rounded-md bg-primary p-2 font-bold text-white' : 'rounded-md bg-surface-alt p-2 text-text-secondary'}>{index + 1}. {label}</li>)}
          </ol>
          <h3 ref={heading} tabIndex={-1} className="font-heading text-lg font-bold text-primary">{steps[step]}</h3>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {step === 0 ? (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-text-secondary">Cari nama orang yang akan menjadi pengurus. Hanya anggota aktif yang ditampilkan.</p>
              <Field label="Cari nama" htmlFor="structure-member-search">
                <Input id="structure-member-search" type="search" autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ketik nama anggota" />
              </Field>
              <Field label="Anggota" htmlFor="structure-member" required>
                <Select id="structure-member" value={personId} onChange={(event) => setPersonId(event.target.value)}>
                  <option value="" disabled>Pilih nama anggota</option>
                  {matchingPeople.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </Select>
              </Field>
              {!matchingPeople.length ? <p className="text-sm text-text-secondary" role="status">Tidak ada nama yang cocok. Coba kata lain.</p> : null}
            </div>
          ) : step === 1 ? (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-text-secondary">Pilih tempat {selectedPerson?.name} bertugas. Daftar jabatan menyesuaikan unit yang dipilih.</p>
              <Field label="Unit atau departemen" htmlFor="structure-department" required>
                <Select id="structure-department" value={departmentId} onChange={(event) => { setDepartmentId(event.target.value); setPositionId('') }}>
                  <option value="" disabled>Pilih unit, misalnya BPH atau Komdigi</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                </Select>
              </Field>
              <Field label="Jabatan" htmlFor="structure-position" required>
                <Select id="structure-position" value={positionId} onChange={(event) => setPositionId(event.target.value)} disabled={!departmentId || !availablePositions.length}>
                  <option value="" disabled>{departmentId ? 'Pilih jabatan' : 'Pilih unit terlebih dahulu'}</option>
                  {availablePositions.map((position) => <option key={position.id} value={position.id}>{position.name}</option>)}
                </Select>
              </Field>
              {departmentId && !availablePositions.length ? <p role="status" className="text-sm text-text-secondary">Unit ini belum memiliki jabatan. Pilih unit lain atau siapkan jabatannya dulu.</p> : null}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-text-secondary">Periksa nama dan jabatan sebelum menyimpan. Urutan pengurus ditentukan otomatis dari jabatan, lalu nama.</p>
              <dl className="grid gap-3 rounded-md border border-border bg-surface-alt p-4 text-sm">
                <div><dt className="text-text-secondary">Anggota</dt><dd className="break-words font-semibold text-primary">{selectedPerson?.name}</dd></div>
                <div><dt className="text-text-secondary">Unit atau departemen</dt><dd className="break-words font-semibold text-primary">{selectedDepartment?.name}</dd></div>
                <div><dt className="text-text-secondary">Jabatan</dt><dd className="break-words font-semibold text-primary">{selectedPosition?.name}</dd></div>
              </dl>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
            {step === 0
              ? <Button variant="secondary" onClick={() => onOpenChange(false)}>Batal</Button>
              : <Button variant="secondary" disabled={saving} onClick={() => moveTo(step - 1)}>Kembali</Button>}
            <Button type="submit" disabled={saving || nextDisabled}>
              {saving ? 'Menyimpan...' : step === 2 ? 'Simpan Pengurus' : 'Lanjut'}
              {!saving && (step === 2 ? <Check className="h-4 w-4" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />)}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  )
}

'use client'

import type { RegStatus } from '@prisma/client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Archive, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { archiveRegistrationAction, updateRegistrationStatusAction } from '@/features/registration/actions'
import { REGISTRATION_STATUS_LABELS, REGISTRATION_TRANSITIONS } from '@/features/registration/domain'

export function RegistrationDetailActions({ id, status, archived }: { id: string; status: RegStatus; archived: boolean }) {
  const router = useRouter()
  const [isUpdating, setIsUpdating] = useState(false)
  const [error, setError] = useState('')
  const [confirmArchive, setConfirmArchive] = useState(false)

  async function update(nextStatus: RegStatus) {
    setIsUpdating(true)
    setError('')
    try {
      const result = await updateRegistrationStatusAction(id, nextStatus)
      if (result?.error) setError(result.error)
      else router.refresh()
    } catch {
      setError('Status pendaftaran belum dapat diperbarui. Coba kembali.')
    } finally {
      setIsUpdating(false)
    }
  }

  async function archive() {
    setIsUpdating(true)
    setError('')
    try {
      const result = await archiveRegistrationAction(id)
      if (result?.error) setError(result.error)
      else router.push('/admin/organization/registrations?view=archived')
    } catch {
      setError('Pendaftaran belum dapat diarsipkan. Coba kembali.')
    } finally {
      setIsUpdating(false)
      setConfirmArchive(false)
    }
  }

  const transitions = REGISTRATION_TRANSITIONS[status]
  return (
    <section className="border border-border bg-surface p-5" aria-labelledby="registration-actions-title">
      <p className="text-xs font-bold uppercase text-accent">Workflow</p>
      <h2 id="registration-actions-title" className="mt-1 border-b border-border pb-3 font-heading text-lg font-extrabold text-primary">Tindakan Pendaftaran</h2>
      {error ? <Alert tone="danger" className="mt-4">{error}</Alert> : null}
      <div className="mt-4 grid gap-3">
        {archived ? <p className="text-sm leading-6 text-text-secondary">Pendaftaran ini sudah diarsipkan dan hanya dapat dibaca.</p> : null}
        {!archived ? transitions.map((next) => (
          <Button
            key={next}
            type="button"
            variant={next === 'REJECTED' ? 'danger' : 'secondary'}
            className="w-full justify-between"
            disabled={isUpdating}
            onClick={() => void update(next)}
          >
            <span>{REGISTRATION_STATUS_LABELS[next]}</span>
            <span aria-hidden="true">→</span>
          </Button>
        )) : null}
        {!archived && !transitions.length ? <p className="text-sm leading-6 text-text-secondary">Pendaftaran ini berada pada status akhir dan tidak memiliki tindakan lanjutan.</p> : null}
      </div>
      {!archived && status !== 'NEW' ? (
        <div className="mt-5 border-t border-border pt-4">
          {!confirmArchive ? (
            <Button type="button" variant="outline" className="w-full justify-between" disabled={isUpdating} onClick={() => { setError(''); setConfirmArchive(true) }}>
              <span>Arsipkan pendaftaran</span><Archive aria-hidden="true" className="h-4 w-4" />
            </Button>
          ) : (
            <div role="group" aria-label="Konfirmasi pengarsipan" className="space-y-3">
              <p className="text-sm leading-6 text-text-secondary">Pendaftaran akan dipindahkan ke arsip. Data pendaftar dan anggota tetap tersimpan.</p>
              <div className="flex gap-2">
                <Button type="button" variant="danger" className="flex-1" disabled={isUpdating} onClick={() => void archive()}>Ya, arsipkan</Button>
                <Button type="button" variant="outline" aria-label="Batal mengarsipkan" disabled={isUpdating} onClick={() => setConfirmArchive(false)}><X className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </div>
      ) : null}
      <p className="mt-4 border-t border-border pt-4 text-xs leading-5 text-text-secondary">Setiap perubahan status dicatat dalam Audit Log.</p>
    </section>
  )
}

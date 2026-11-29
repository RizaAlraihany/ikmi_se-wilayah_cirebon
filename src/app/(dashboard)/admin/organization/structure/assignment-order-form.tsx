'use client'

import { useEffect, useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { updateStructureAssignmentOrderAction } from '@/features/structure/actions'

export function AssignmentOrderForm({
  assignmentId,
  memberName,
  initialOrder,
}: {
  assignmentId: string
  memberName: string
  initialOrder: number
}) {
  const router = useRouter()
  const fieldId = useId()
  const [sortOrder, setSortOrder] = useState(String(initialOrder))
  const [savedOrder, setSavedOrder] = useState(initialOrder)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setSortOrder(String(initialOrder))
    setSavedOrder(initialOrder)
  }, [initialOrder])

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      const result = await updateStructureAssignmentOrderAction(assignmentId, {
        sortOrder: Number(sortOrder),
      })
      if (!result.success) {
        setError(result.message || 'Urutan belum dapat disimpan.')
        return
      }
      setSavedOrder(Number(sortOrder))
      router.refresh()
    } catch {
      setError('Urutan belum dapat disimpan. Coba lagi.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-2">
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`assignment-order-${fieldId}`}>
          Urutan tampil {memberName}
        </label>
        <Input
          id={`assignment-order-${fieldId}`}
          type="number"
          min={0}
          max={999}
          step={1}
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `assignment-order-error-${fieldId}` : undefined}
          className="w-20"
        />
        <Button type="submit" size="sm" variant="outline" disabled={isLoading || Number(sortOrder) === savedOrder}>
          {isLoading ? 'Menyimpan...' : 'Simpan'}
        </Button>
      </form>
      {error ? <Alert id={`assignment-order-error-${fieldId}`} tone="danger">{error}</Alert> : null}
    </div>
  )
}

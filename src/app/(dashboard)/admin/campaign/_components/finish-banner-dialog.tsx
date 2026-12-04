'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { finishHomepageBanner } from '@/features/homepage-banner/actions'
import { CAMPAIGN_NEWS_CTA, uniqueLinkedCampaignNews } from '@/features/homepage-banner/domain'

type News = { id: string; title: string; slug: string; programId: string | null; agendaProgramId: string | null }

export function FinishBannerDialog({ id, title, programId, archived, publications }: {
  id: string
  title: string
  programId: string | null
  archived: boolean
  publications: News[]
}) {
  const router = useRouter()
  const fieldId = useId()
  const busy = useRef(false)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const suggested = uniqueLinkedCampaignNews(publications, programId)
  const [slug, setSlug] = useState('')
  const changeOpen = useCallback((next: boolean) => {
    if (!busy.current) setOpen(next)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || !slug) return
    const data = new FormData(event.currentTarget)
    busy.current = true
    setPending(true)
    setError('')
    try {
      const result = await finishHomepageBanner(id, data)
      if (!result.success) {
        setError(result.error)
        return
      }
      setOpen(false)
      router.refresh()
    } catch {
      setError('Banner belum dapat disimpan. Coba lagi.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" className="mt-2" onClick={() => {
        setSlug(suggested?.slug || '')
        setError('')
        changeOpen(true)
      }}>Tandai Selesai</Button>
      <Dialog open={open} onOpenChange={changeOpen} title="Tandai acara selesai?" description={title + ' tetap memakai gambar yang sama. Jika banner tayang di Beranda, labelnya menjadi Selesai dan tombolnya membuka berita acara.'}>
        <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
          <div>
            <label className="block text-sm font-semibold text-primary" htmlFor={fieldId}>Berita acara terbit</label>
            <select id={fieldId} name="slug" value={slug} disabled={pending || !publications.length} required onChange={(event) => setSlug(event.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-primary">
              <option value="">Pilih berita acara</option>
              {publications.map((post) => <option key={post.id} value={post.slug}>{post.title}</option>)}
            </select>
            <p className="mt-1 text-sm text-text-secondary">{!publications.length ? 'Terbitkan berita acara terlebih dahulu.' : slug ? 'Tombol: ' + CAMPAIGN_NEWS_CTA : 'Pilih berita yang akan dibuka dari banner.'}</p>
          </div>
          {archived ? (
            <div>
              <label className="block text-sm font-semibold text-primary" htmlFor={fieldId + '-end'}>Tayang sampai (WIB)</label>
              <input id={fieldId + '-end'} name="endAt" type="datetime-local" required disabled={pending} className="mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-primary" />
              <p className="mt-1 text-sm text-text-secondary">Banner yang sudah masuk arsip akan kembali ke arsip otomatis setelah jadwal baru ini berakhir.</p>
            </div>
          ) : null}
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={pending} onClick={() => changeOpen(false)}>Batal</Button>
            <Button type="submit" disabled={pending || !slug}>{pending ? 'Menyimpan...' : 'Ya, tandai selesai'}</Button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

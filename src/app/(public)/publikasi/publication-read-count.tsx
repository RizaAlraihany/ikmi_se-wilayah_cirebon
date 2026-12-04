'use client'

import { useEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import { recordPublicationRead } from '@/features/blog/publication-read-action'

const readsThisTab = new Set<string>()
const formatter = new Intl.NumberFormat('id-ID')

export function PublicationReadCount({ slug, initialCount }: { slug: string; initialCount: number | null }) {
  const [count, setCount] = useState(initialCount)

  useEffect(() => {
    if (initialCount === null) return
    const key = 'ikmi:publication-read:' + slug
    let timer: number | undefined
    let active = true

    function wasRecorded() {
      if (readsThisTab.has(key)) return true
      try { return window.sessionStorage.getItem(key) === '1' } catch { return false }
    }

    function schedule() {
      window.clearTimeout(timer)
      if (document.visibilityState !== 'visible' || wasRecorded()) return
      timer = window.setTimeout(() => {
        if (wasRecorded()) return
        readsThisTab.add(key)
        void recordPublicationRead(slug).then((result) => {
          if (typeof result !== 'number') {
            readsThisTab.delete(key)
            return
          }
          try { window.sessionStorage.setItem(key, '1') } catch { /* Keep the in-memory guard. */ }
          if (active) setCount(result)
        }).catch(() => { readsThisTab.delete(key) })
      }, 3000)
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [initialCount, slug])

  if (count === null) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary" title="Artikel terbuka setidaknya tiga detik">
      <Eye className="h-4 w-4" aria-hidden="true" />
      {formatter.format(count)} kali dibaca
    </span>
  )
}

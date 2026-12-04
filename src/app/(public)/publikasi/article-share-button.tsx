'use client'

import { useEffect, useState } from 'react'
import { Bookmark, Check, Heart, Share2 } from 'lucide-react'

function readPreference(key: string) {
  try { return window.localStorage.getItem(key) === 'true' } catch { return false }
}

function setPreference(key: string, enabled: boolean) {
  try {
    if (enabled) window.localStorage.setItem(key, 'true')
    else window.localStorage.removeItem(key)
  } catch {
    // Selection still works in the current tab if storage is unavailable.
  }
}

export function ArticleActionButtons({ title, canonicalUrl }: { title: string; canonicalUrl: string }) {
  const pathname = new URL(canonicalUrl).pathname
  const likeKey = 'ikmi-liked-article:' + pathname
  const bookmarkKey = 'ikmi-bookmarked-article:' + pathname
  const [copied, setCopied] = useState(false)
  const [bookmarked, setBookmarked] = useState(false)
  const [liked, setLiked] = useState(false)
  const [shareFailed, setShareFailed] = useState(false)

  useEffect(() => {
    setLiked(readPreference(likeKey))
    setBookmarked(readPreference(bookmarkKey))
  }, [bookmarkKey, likeKey])

  function handleBookmark() {
    setPreference(bookmarkKey, !bookmarked)
    setBookmarked(!bookmarked)
  }

  function handleLike() {
    setPreference(likeKey, !liked)
    setLiked(!liked)
  }

  async function handleShare() {
    setShareFailed(false)
    if (navigator.share) {
      try {
        await navigator.share({ title, url: canonicalUrl })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }

    try {
      await navigator.clipboard.writeText(canonicalUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setShareFailed(true)
    }
  }

  const buttonClass = 'inline-flex h-11 w-11 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-alt hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={handleBookmark} className={buttonClass} aria-label={bookmarked ? 'Hapus bookmark artikel' : 'Bookmark artikel'} aria-pressed={bookmarked} title={bookmarked ? 'Bookmark disimpan' : 'Bookmark artikel'}>
        <Bookmark className="h-4 w-4" fill={bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
      <button type="button" onClick={handleLike} className={buttonClass} aria-label="Suka artikel" aria-pressed={liked} title={liked ? 'Batalkan suka' : 'Suka artikel'}>
        <Heart className={liked ? 'h-4 w-4 text-danger' : 'h-4 w-4'} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
      <button type="button" onClick={handleShare} className={buttonClass} aria-label={copied ? 'Link artikel disalin' : 'Bagikan artikel'} title={copied ? 'Link disalin' : 'Bagikan artikel'}>
        {copied ? <Check className="h-4 w-4 text-primary" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
      </button>
      {shareFailed ? <a href={canonicalUrl} className="text-xs underline">Buka tautan artikel untuk disalin</a> : null}
    </div>
  )
}

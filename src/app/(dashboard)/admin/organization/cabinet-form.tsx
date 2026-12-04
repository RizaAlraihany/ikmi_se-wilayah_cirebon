'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { updateCabinetAction } from '@/features/organization/actions'
import { uploadAboutImageAction } from '@/features/web-config/actions'
import { actionPayloadError } from '@/core/storage/action-payload'
import type { CabinetInput } from '@/features/organization/cabinet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

export function CabinetForm({ periodId, cabinet, usesPublicFallback = false }: { periodId: string; cabinet?: CabinetInput | null; usesPublicFallback?: boolean }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [logoUrl, setLogoUrl] = useState(cabinet?.logoUrl || '')
  const [uploading, setUploading] = useState(false)

  async function uploadLogo(file?: File) {
    if (!file) return
    setUploading(true)
    setMessage('')
    try {
      const formData = new FormData()
      formData.set('file', file)
      const sizeError = actionPayloadError(formData)
      if (sizeError) return setMessage(sizeError)
      const result = await uploadAboutImageAction(formData)
      if (result.error || !result.url) return setMessage(result.error || 'Logo belum dapat diunggah.')
      setLogoUrl(result.url)
    } catch {
      setMessage('Logo belum dapat diunggah. Silakan coba lagi.')
    } finally {
      setUploading(false)
    }
  }

  async function save(form: FormData) {
    if (uploading) return
    setSaving(true)
    try {
      const text = (key: string) => String(form.get(key) || '')
      const result = await updateCabinetAction(periodId, { tagline: text('tagline'), description: text('description'), vision: text('vision'), missions: text('missions').split('\n').map((line) => line.trim()).filter(Boolean), logoUrl })
      setMessage(result.error || 'Profil kabinet tersimpan.')
      if (!result.error) router.refresh()
    } catch {
      setMessage('Profil kabinet belum dapat disimpan. Silakan coba lagi.')
    } finally {
      setSaving(false)
    }
  }
  return <form action={save} className="mt-4 grid gap-3 border-t border-border pt-4" aria-label="Profil kabinet">
    <h2 className="font-heading text-lg font-bold text-primary">Profil, Visi dan Misi Kabinet</h2>
    {usesPublicFallback ? <p className="text-sm leading-6 text-text-secondary">Kolom visi atau misi yang belum disimpan untuk periode ini diisi dari teks yang tampil di halaman Tentang. Perubahan hanya tersimpan setelah Anda menekan Simpan profil kabinet.</p> : null}
    <Input name="tagline" aria-label="Tagline kabinet" placeholder="Tagline kabinet" defaultValue={cabinet?.tagline} maxLength={200} />
    <Textarea name="description" aria-label="Deskripsi kabinet" placeholder="Deskripsi kabinet" defaultValue={cabinet?.description} maxLength={2000} />
    <Field label="Visi kabinet" htmlFor="cabinet-vision" required>
      <Textarea id="cabinet-vision" name="vision" required defaultValue={cabinet?.vision} maxLength={2000} />
    </Field>
    <Field label="Misi kabinet" htmlFor="cabinet-missions" description="Tulis satu misi per baris." required>
      <Textarea id="cabinet-missions" name="missions" required defaultValue={cabinet?.missions.join('\n')} rows={7} />
    </Field>
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Input name="logoUrl" aria-label="URL logo kabinet" placeholder="URL gambar logo kabinet" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={2048} /><Input aria-label="Unggah logo kabinet" type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/png,image/jpeg,image/webp,image/heic,image/heif" disabled={saving || uploading} onChange={(event) => void uploadLogo(event.target.files?.[0])} /></div><div className="relative flex min-h-32 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-alt">{logoUrl ? <Image src={logoUrl} alt="Preview logo kabinet" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-contain" /> : <span className="text-xs text-muted">Belum ada logo</span>}</div></div>
    <Button type="submit" disabled={saving || uploading}>{saving ? 'Menyimpan...' : 'Simpan profil kabinet'}</Button>
    {message ? <p role="status">{message}</p> : null}
  </form>
}

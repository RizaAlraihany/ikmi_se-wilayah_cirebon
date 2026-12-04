'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { archiveHomepageBanner, createHomepageBanner, updateHomepageBanner } from '@/features/homepage-banner/actions'
import { CAMPAIGN_NEWS_CTA, campaignPublicationSlug, formatJakartaCampaignDatetime, uniqueLinkedCampaignNews } from '@/features/homepage-banner/domain'
import { uploadKomdigiWebImageAction } from '@/features/web-config/actions'
import { actionPayloadError } from '@/core/storage/action-payload'
import { preparePublicationImage, PublicationImageError } from '@/core/storage/publication-image-client'

type BannerFormData = {
  id: string
  programId: string | null
  internalTitle: string
  phase: 'BEFORE' | 'PRA' | 'AFTER' | 'GENERAL'
  headline: string
  supportingText: string | null
  desktopImage: string | null
  mobileImage: string | null
  ctaLabel: string | null
  ctaUrl: string | null
  startAt: Date | null
  endAt: Date | null
  priority: number
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'PAUSED' | 'ARCHIVED'
}

type ProgramOption = { id: string; name: string }

interface Props {
  banner?: BannerFormData
  programs: ProgramOption[]
  publications: { id: string; title: string; slug: string; programId?: string | null; agendaProgramId?: string | null }[]
}

export function BannerForm({ banner, programs, publications }: Props) {
  const router = useRouter()
  const [phase, setPhase] = useState<BannerFormData['phase']>(banner?.phase || 'BEFORE')
  const [endAt, setEndAt] = useState(formatJakartaCampaignDatetime(banner?.endAt))
  const [afterSlug, setAfterSlug] = useState<string | null>(
    banner?.phase === 'AFTER' ? campaignPublicationSlug(banner.ctaUrl) : null,
  )
  const mayMarkFinished = banner?.phase === 'PRA' || banner?.phase === 'AFTER'
  const isFinished = phase === 'AFTER'
  const linkedNews = uniqueLinkedCampaignNews(publications, banner?.programId)
  const suggestedSlug = afterSlug ?? linkedNews?.slug ?? ''
  const selectedNews = publications.find((post) => post.slug === suggestedSlug)
  function changePhase(next: BannerFormData['phase']) {
    if (next === 'AFTER' && endAt && endAt < formatJakartaCampaignDatetime(new Date())) setEndAt('')
    setPhase(next)
  }
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [desktopImage, setDesktopImage] = useState(banner?.desktopImage || '')
  const [mobileImage, setMobileImage] = useState(banner?.mobileImage || '')
  const [ctaUrl, setCtaUrl] = useState(banner?.phase === 'AFTER' ? '' : banner?.ctaUrl || '')
  const [ctaLabel, setCtaLabel] = useState(banner?.phase === 'AFTER' ? '' : banner?.ctaLabel || '')
  const [programCtaGenerated, setProgramCtaGenerated] = useState(false)

  async function uploadImage(file: File | undefined, target: 'desktop' | 'mobile') {
    if (!file) return
    setLoading(true)
    setError(null)
    try {
      const data = await preparePublicationImage(file)
      const result = await uploadKomdigiWebImageAction(data)
      if (result.url) (target === 'desktop' ? setDesktopImage : setMobileImage)(result.url)
      else setError(result.error || 'Gambar belum dapat diunggah.')
    } catch (error) {
      setError(error instanceof PublicationImageError ? error.message : 'Gambar belum dapat diunggah. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setError(null)
    setLoading(true)
    const formData = new FormData(event.currentTarget)
    try {
      const sizeError = actionPayloadError(formData)
      if (sizeError) { setError(sizeError); return }
      const result = banner
        ? await updateHomepageBanner(banner.id, formData)
        : await createHomepageBanner(formData)
      if (result.success) { router.push('/admin/campaign'); router.refresh() }
      else setError(result.error || 'Banner belum dapat disimpan.')
    } catch { setError('Banner belum dapat disimpan. Periksa koneksi lalu coba kembali.') }
    finally { setLoading(false) }
  }

  async function onArchive() {
    if (!banner) return
    setError(null)
    setLoading(true)
    try {
      const result = await archiveHomepageBanner(banner.id)
      if (result.success) { router.push('/admin/campaign'); router.refresh() }
      else { setArchiveOpen(false); setError(result.error || 'Banner belum dapat diarsipkan.') }
    } catch { setError('Banner belum dapat diarsipkan. Periksa koneksi lalu coba kembali.') }
    finally { setLoading(false) }
  }

  return (
    <>
      <form onSubmit={onSubmit} aria-busy={loading} className="mx-auto max-w-5xl space-y-10">
        {error ? <Alert tone="danger" title="Perubahan belum tersimpan">{error}</Alert> : null}

        <section className="border-t border-border pt-6" aria-labelledby="campaign-content-heading">
          <h2 id="campaign-content-heading" className="font-heading text-xl font-extrabold text-primary">{phase === 'BEFORE' ? '1. Pengumuman Coming Soon' : phase === 'PRA' ? '2. Materi acara Sedang Berjalan' : phase === 'AFTER' ? '3. Tandai acara Selesai' : 'Konten campaign'}</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">{isFinished ? 'Judul, teks, dan gambar tetap memakai banner acara ini.' : phase === 'BEFORE' ? 'Unggah materi pengumuman dan tautan pendaftaran atau informasi sebelum acara dimulai.' : 'Unggah materi acara yang sedang berlangsung. Materi ini akan dipakai lagi setelah acara selesai.'}</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Field label="Judul internal" htmlFor="internalTitle" required>
              <Input id="internalTitle" name="internalTitle" required minLength={3} maxLength={120} readOnly={isFinished} defaultValue={banner?.internalTitle} placeholder="Contoh: Pra-PRABUMI Agustus" />
            </Field>
            <Field label="Fase campaign" htmlFor="phase" required>
              <Select id="phase" name="phase" required value={phase} onChange={(event) => changePhase(event.target.value as BannerFormData['phase'])}>
                {banner?.phase === 'GENERAL' ? <option value="GENERAL">Umum (arsip lama)</option> : null}
                {!banner || banner.phase === 'BEFORE' || banner.phase === 'GENERAL' ? <option value="BEFORE">Coming Soon</option> : null}
                {!banner || mayMarkFinished || banner.phase === 'GENERAL' ? <option value="PRA">Sedang Berjalan</option> : null}
                {mayMarkFinished ? <option value="AFTER">Selesai</option> : null}
              </Select>
            </Field>
            <Field label={phase === 'BEFORE' ? 'Headline pengumuman' : 'Headline acara'} htmlFor="headline" required className="md:col-span-2">
              <Input id="headline" name="headline" required minLength={3} maxLength={160} readOnly={isFinished} defaultValue={banner?.headline} placeholder="Pesan utama yang singkat dan jelas" />
            </Field>
            <Field label="Teks pendukung" htmlFor="supportingText" description="Opsional, maksimal 320 karakter." className="md:col-span-2">
              <Textarea id="supportingText" name="supportingText" maxLength={320} readOnly={isFinished} defaultValue={banner?.supportingText || ''} rows={4} />
            </Field>
          </div>
        </section>

        <section className="border-t border-border pt-6" aria-labelledby="campaign-image-heading">
          <h2 id="campaign-image-heading" className="font-heading text-xl font-extrabold text-primary">{isFinished ? 'Gambar acara yang sudah tersimpan' : phase === 'BEFORE' ? 'Gambar pengumuman' : 'Gambar banner acara'}</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">Gunakan URL HTTPS Cloudinary. Gambar mobile terpisah mencegah crop utama terpotong pada layar 360–430px.</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Field label="Gambar desktop" htmlFor="desktopImage" required description="Disarankan rasio lebar 16:8.">
              <Input id="desktopImage" name="desktopImage" type="text" inputMode="url" required maxLength={2048} readOnly={isFinished} value={desktopImage} onChange={(event) => setDesktopImage(event.target.value)} placeholder="https://res.cloudinary.com/..." />
              <Input aria-label="Unggah gambar desktop" type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/png,image/jpeg,image/webp,image/heic,image/heif" hidden={isFinished} disabled={loading || isFinished} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadImage(file, 'desktop') }} />
            </Field>
            <Field label="Gambar mobile (opsional)" htmlFor="mobileImage" description="Disarankan rasio potret 4:5. Jika kosong, gambar desktop akan dipakai dengan crop responsif di layar mobile.">
              <Input id="mobileImage" name="mobileImage" type="text" inputMode="url" maxLength={2048} readOnly={isFinished} value={mobileImage} onChange={(event) => setMobileImage(event.target.value)} placeholder="Kosongkan untuk memakai gambar desktop" />
              <Input aria-label="Unggah gambar mobile" type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/png,image/jpeg,image/webp,image/heic,image/heif" hidden={isFinished} disabled={loading || isFinished} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadImage(file, 'mobile') }} />
            </Field>
          </div>
        </section>

        {isFinished ? (
          <section className="border-t border-border pt-6" aria-labelledby="campaign-news-heading">
            <h2 id="campaign-news-heading" className="font-heading text-xl font-extrabold text-primary">Berita acara dan CTA</h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">Beranda memberi label Selesai pada banner yang sama. Tautan dibuat dari berita yang telah terbit; URL tidak perlu diketik.</p>
            <input type="hidden" name="programId" value={banner?.programId || ''} />
            <input type="hidden" name="ctaUrl" value={selectedNews ? '/publikasi/' + selectedNews.slug : ''} />
            <input type="hidden" name="ctaLabel" value={selectedNews ? CAMPAIGN_NEWS_CTA : ''} />
            <div className="mt-5">
              <Field label="Berita acara terbit" htmlFor="afterPublication" description={linkedNews && afterSlug === null ? 'Berita dipilih otomatis karena hanya ada satu berita terbit yang terhubung ke program ini.' : 'Jika ada beberapa berita atau program belum ditautkan, pilih berita yang tepat.'}>
                <Select id="afterPublication" value={selectedNews?.slug || ''} onChange={(event) => setAfterSlug(event.target.value)}>
                  <option value="">Pilih berita acara</option>
                  {publications.map((post) => <option key={post.id} value={post.slug}>{post.title}</option>)}
                </Select>
              </Field>
              {selectedNews ? <p className="mt-2 text-sm text-text-secondary">{CAMPAIGN_NEWS_CTA}: /publikasi/{selectedNews.slug}</p> : <p className="mt-2 text-sm text-text-secondary">Jika belum ada berita, simpan sebagai Draft dulu. Banner Selesai tidak dapat ditayangkan tanpa berita terbit.</p>}
            </div>
          </section>
        ) : (
        <section className="border-t border-border pt-6" aria-labelledby="campaign-action-heading">
          <h2 id="campaign-action-heading" className="font-heading text-xl font-extrabold text-primary">Tautan dan Program</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">CTA bersifat opsional, tetapi label dan URL harus diisi bersama.</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Field label="Label CTA" htmlFor="ctaLabel">
              <Input id="ctaLabel" name="ctaLabel" maxLength={48} value={ctaLabel} onChange={(event) => { setCtaLabel(event.target.value); setProgramCtaGenerated(false) }} placeholder="Contoh: Baca Berita Acara" />
            </Field>
            <Field label="URL CTA" htmlFor="ctaUrl" description="Untuk setelah kegiatan, pilih publikasi yang sudah terbit.">
              <Input id="ctaUrl" name="ctaUrl" type="text" inputMode="url" maxLength={2048} value={ctaUrl} onChange={(event) => { setCtaUrl(event.target.value); setProgramCtaGenerated(false) }} placeholder="/publikasi/berita-acara" />
            </Field>
            <Field label="Program terkait" htmlFor="programId" description="Hanya Program PUBLIC dengan campaign diaktifkan yang dapat dipilih." className="md:col-span-2">
              <Select id="programId" name="programId" defaultValue={banner?.programId || ''} onChange={(event) => {
                if (event.target.value && !ctaUrl) {
                  setCtaUrl('/kegiatan')
                  setCtaLabel('Lihat Kegiatan')
                  setProgramCtaGenerated(true)
                } else if (!event.target.value && programCtaGenerated) {
                  setCtaUrl('')
                  setCtaLabel('')
                  setProgramCtaGenerated(false)
                }
              }}>
                <option value="">Tanpa Program terkait</option>
                {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
              </Select>
              {programs.length === 0 ? <p className="text-sm text-text-muted">Belum ada Program publik yang mengaktifkan campaign.</p> : null}
            </Field>
          </div>
        </section>
        )}

        <section className="border-t border-border pt-6" aria-labelledby="campaign-schedule-heading">
          <h2 id="campaign-schedule-heading" className="font-heading text-xl font-extrabold text-primary">Publikasi dan jadwal</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">Seluruh waktu dibaca sebagai Asia/Jakarta. Status Dijeda selalu mengeluarkan banner dari homepage.</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Field label="Status" htmlFor="status" required>
              <Select id="status" name="status" required defaultValue={banner?.status === 'ARCHIVED' ? 'DRAFT' : banner?.status || 'DRAFT'}>
                <option value="DRAFT">Draft</option>
                <option value="SCHEDULED">Terjadwal</option>
                <option value="PUBLISHED">Dipublikasikan</option>
                <option value="PAUSED">Dijeda</option>
              </Select>
            </Field>
            <Field label="Prioritas" htmlFor="priority" description="-100 sampai 100. Angka lebih tinggi tampil lebih dahulu.">
              <Input id="priority" name="priority" type="number" min={-100} max={100} defaultValue={banner?.priority ?? 0} />
            </Field>
            <Field label="Mulai tampil" htmlFor="startAt" description="Wajib untuk status Terjadwal.">
              <Input id="startAt" name="startAt" type="datetime-local" defaultValue={formatJakartaCampaignDatetime(banner?.startAt)} />
            </Field>
            <Field label="Selesai tampil" htmlFor="endAt" description="Opsional; harus setelah waktu mulai.">
              <Input id="endAt" name="endAt" type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} />
            </Field>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div>{banner && banner.status !== 'ARCHIVED' ? <Button type="button" variant="danger" onClick={() => setArchiveOpen(true)} disabled={loading}>Arsipkan Banner</Button> : null}</div>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Button type="button" variant="secondary" onClick={() => router.back()} disabled={loading}>Batal</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Menyimpan…' : 'Simpan Banner'}</Button>
          </div>
        </div>
      </form>

      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen} title="Arsipkan banner?" description="Banner akan dihapus dari daftar aktif dan tidak lagi tampil di homepage.">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setArchiveOpen(false)} disabled={loading}>Batal</Button>
          <Button variant="danger" onClick={onArchive} disabled={loading}>{loading ? 'Mengarsipkan…' : 'Ya, arsipkan'}</Button>
        </div>
      </Dialog>
    </>
  )
}

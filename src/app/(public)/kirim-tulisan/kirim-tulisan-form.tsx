'use client'

import { actionPayloadError } from '@/core/storage/action-payload'

import { useEffect, useState } from 'react'
import { useForm, Controller, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { submitKaryaTulisSchema, SubmitKaryaTulisInput } from '@/features/kirim-tulisan/schemas'
import { hasMeaningfulArticleContent } from '@/features/blog/article-html-client'
import { ArticleRenderer } from '@/app/(public)/_components/article-renderer'
import { discardWritingDocxImportAction, discardWritingDocumentUploadAction, finalizeWritingInlineImageUploadAction, importWritingDocxAction, prepareWritingDocumentUploadAction, prepareWritingInlineImageUploadAction, submitKaryaTulisAction } from '@/features/kirim-tulisan/actions'
import { MAX_DOCUMENT_SIZE } from '@/core/storage/file-validator'
import { ArticleEditor } from '@/components/ui/editor'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { ListboxSelect } from '@/components/ui/listbox-select'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { AlertCircle, CheckCircle2, UploadCloud, FileText, X } from 'lucide-react'

const MAX_WRITING_INLINE_IMAGE_SIZE = 5 * 1024 * 1024
const SUBMISSION_SESSION_KEY = 'ikmi-writing-submission-session'

function isUuid(value: string | null): value is string {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
}

export function KirimTulisanForm() {
  const [globalError, setGlobalError] = useState<string>('')
  const [success, setSuccess] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [stagedDocumentToken, setStagedDocumentToken] = useState<string | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [isUploadingDocument, setIsUploadingDocument] = useState(false)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  const [blockingImageFailures, setBlockingImageFailures] = useState<Array<{ marker: string; message: string }>>([])
  const [imageFailuresReviewed, setImageFailuresReviewed] = useState(false)
  const [importSessionId, setImportSessionId] = useState<string | null>(null)
  const [importAssetManifest, setImportAssetManifest] = useState<string | null>(null)
  const [importedImageUrls, setImportedImageUrls] = useState<string[]>([])
  const [submissionToken, setSubmissionToken] = useState('')
  const [submissionSession, setSubmissionSession] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    setSubmissionToken(window.crypto.randomUUID())
    try {
      const existing = window.sessionStorage.getItem(SUBMISSION_SESSION_KEY)
      const sessionId = isUuid(existing) ? existing : window.crypto.randomUUID()
      if (sessionId !== existing) window.sessionStorage.setItem(SUBMISSION_SESSION_KEY, sessionId)
      setSubmissionSession(sessionId)
    } catch {
      // Keep the current tab's signal in memory when browser storage is blocked.
      setSubmissionSession(window.crypto.randomUUID())
    }
  }, [])

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
    reset,
    getValues,
    setValue,
    setError,
    clearErrors,
  } = useForm<SubmitKaryaTulisInput>({
    resolver: zodResolver(submitKaryaTulisSchema),
    defaultValues: {
      category: 'Opini',
      authorStatus: 'Anggota',
      content: '',
    },
  })
  const authorStatus = useWatch({ control, name: 'authorStatus' })
  const previewTitle = useWatch({ control, name: 'title' })
  const previewSummary = useWatch({ control, name: 'summary' })
  const previewCategory = useWatch({ control, name: 'category' })
  const previewContent = useWatch({ control, name: 'content' }) || ''
  const hasUnresolvedImageFailureMarkers = blockingImageFailures.some(({ marker }) => previewContent.includes(marker))

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (!selectedFile) return
    if (selectedFile.size > MAX_DOCUMENT_SIZE) {
      setGlobalError('Ukuran dokumen maksimal 10 MB.')
      e.target.value = ''
      return
    }
    if (!selectedFile.name.toLowerCase().endsWith('.docx') && !selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setGlobalError('Format lampiran harus PDF atau DOCX.')
      e.target.value = ''
      return
    }

    if (stagedDocumentToken) void discardWritingDocumentUploadAction(stagedDocumentToken)
    setFile(null)
    setStagedDocumentToken(null)
    setGlobalError('')
    setIsUploadingDocument(true)
    let stagedToken: string | null = null
    try {
      const inferredMime = selectedFile.type || (selectedFile.name.toLowerCase().endsWith('.docx')
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf')
      const prepared = await prepareWritingDocumentUploadAction(selectedFile.name, inferredMime, selectedFile.size)
      if ('error' in prepared) {
        setGlobalError(prepared.error || 'Dokumen belum dapat disiapkan untuk diunggah.')
        return
      }
      stagedToken = prepared.token

      const payload = new FormData()
      payload.set('file', selectedFile)
      payload.set('api_key', prepared.apiKey)
      payload.set('timestamp', String(prepared.params.timestamp))
      payload.set('signature', prepared.signature)
      payload.set('public_id', prepared.params.public_id)
      payload.set('type', prepared.params.type)
      payload.set('overwrite', String(prepared.params.overwrite))
      const response = await fetch(prepared.uploadUrl, { method: 'POST', body: payload })
      const uploaded = await response.json() as { public_id?: string; bytes?: number; error?: { message?: string } }
      if (!response.ok || uploaded.public_id !== prepared.publicId || uploaded.bytes !== selectedFile.size) {
        await discardWritingDocumentUploadAction(prepared.token)
        setGlobalError(uploaded.error?.message || 'Dokumen gagal disimpan. Silakan coba kembali.')
        return
      }
      setFile(selectedFile)
      setStagedDocumentToken(prepared.token)
    } catch {
      if (stagedToken) await discardWritingDocumentUploadAction(stagedToken).catch(() => undefined)
      setGlobalError('Dokumen gagal diunggah. Periksa koneksi lalu coba kembali.')
    } finally {
      setIsUploadingDocument(false)
    }
  }

  const removeFile = async () => {
    const activeSessionId = importSessionId
    const activeManifest = importAssetManifest
    const currentContent = getValues('content') || ''
    const contentStillReferencesImportedImage = importedImageUrls.some((url) => currentContent.includes(url))

    setFile(null)
    const activeDocumentToken = stagedDocumentToken
    setStagedDocumentToken(null)
    setImportWarnings([])
    setGlobalError('')

    if (activeDocumentToken) {
      await discardWritingDocumentUploadAction(activeDocumentToken).catch(() => undefined)
    }

    // Keep ownership state while the editor still points at a temporary image.
    // Removing that session here would leave the user with broken image URLs.
    if (!activeSessionId || !activeManifest || contentStillReferencesImportedImage) return

    setImportSessionId(null)
    setImportAssetManifest(null)
    setImportedImageUrls([])
    try {
      const result = await discardWritingDocxImportAction(activeSessionId, activeManifest)
      if (!result.success) return
    } catch {
      // The temporary tag remains in place when cleanup is unavailable, so the
      // reference-aware stale sweep can safely retry it later.
    }
  }

  const importDocx = async () => {
    if (!file || !stagedDocumentToken || !file.name.toLowerCase().endsWith('.docx')) return
    const current = getValues()
    if (hasMeaningfulArticleContent(current.content) || current.title?.trim() || current.summary?.trim()) {
      if (!window.confirm('Impor DOCX akan mengganti judul, ringkasan, dan isi editor saat ini. Lanjutkan?')) return
    }
    setGlobalError('')
    setIsImporting(true)
    try {
      const result = await importWritingDocxAction(stagedDocumentToken)
      if (!result.success || !('html' in result)) {
        setGlobalError(result.error || 'Dokumen DOCX belum dapat diimpor.')
        return
      }
      const previousImportSessionId = importSessionId
      const previousImportManifest = importAssetManifest
      setValue('title', result.title || '', { shouldDirty: true, shouldValidate: true })
      setValue('summary', result.excerpt || '', { shouldDirty: true, shouldValidate: true })
      setValue('content', result.html, { shouldDirty: true, shouldValidate: true })
      clearErrors('content')
      setImportWarnings(result.warnings)
      setBlockingImageFailures(result.blockingImageFailures || [])
      setImageFailuresReviewed(false)
      setImportSessionId(result.importSessionId)
      setImportAssetManifest(result.importAssetManifest)
      setImportedImageUrls(result.importedImages?.map((image) => image.url) || [])
      if (previousImportSessionId && previousImportManifest && previousImportSessionId !== result.importSessionId) {
        void discardWritingDocxImportAction(previousImportSessionId, previousImportManifest).then((cleanupResult) => {
          if (!cleanupResult.success) return
        }).catch(() => undefined)
      }
    } catch {
      setGlobalError('Dokumen DOCX belum dapat diimpor. Anda tetap dapat mengirimkannya sebagai lampiran.')
    } finally {
      setIsImporting(false)
    }
  }

  const onSubmit = async (data: SubmitKaryaTulisInput) => {
    if (isImporting || isUploadingDocument || isUploadingImage) return
    setGlobalError('')
    if (!hasMeaningfulArticleContent(data.content)) {
      setError('content', { type: 'validate', message: 'Isi tulisan wajib tersedia di editor. Impor DOCX atau tulis langsung sebelum mengirim.' })
      setShowPreview(false)
      return
    }
    if (blockingImageFailures.some(({ marker }) => (data.content || '').includes(marker))) {
      setError('content', { type: 'validate', message: 'Ganti atau hapus setiap penanda gambar DOCX dari isi tulisan sebelum mengirim.' })
      setShowPreview(false)
      return
    }
    if (blockingImageFailures.length > 0 && !imageFailuresReviewed) {
      setGlobalError('Tinjau gambar DOCX yang gagal diimpor. Ganti atau hapus penandanya, lalu konfirmasikan sebelum mengirim.')
      setShowPreview(false)
      return
    }

    const formData = new FormData()
    formData.append('title', data.title)
    formData.append('category', data.category)
    if (data.topic) formData.append('topic', data.topic)
    if (data.summary) formData.append('summary', data.summary)
    formData.append('content', data.content || '')
    formData.append('authorName', data.authorName)
    formData.append('authorEmail', data.authorEmail)
    formData.append('authorWhatsapp', data.authorWhatsapp || '')
    formData.append('authorStatus', data.authorStatus)
    if (data.authorUnit) formData.append('authorUnit', data.authorUnit)
    formData.append('consent', data.consent)
    const activeSubmissionToken = submissionToken || window.crypto.randomUUID()
    if (!submissionToken) setSubmissionToken(activeSubmissionToken)
    formData.append('submissionToken', activeSubmissionToken)
    formData.append('submissionSession', submissionSession)
    if (importSessionId) formData.append('docxImportSessionId', importSessionId)
    if (importAssetManifest) formData.append('docxImportManifest', importAssetManifest)
    if (file && !stagedDocumentToken) {
      setGlobalError('Tunggu hingga unggahan dokumen selesai sebelum mengirim.')
      return
    }
    if (stagedDocumentToken) formData.append('stagedDocumentToken', stagedDocumentToken)

    // Honeypot
    formData.append('bot_field', '')

    const sizeError = actionPayloadError(formData)
    if (sizeError) { setGlobalError(sizeError); return }
    try {
    const result = await submitKaryaTulisAction(formData)

    if (result.success) {
      setSuccess(result.submissionNumber ?? 'Terkirim')
      reset()
      setFile(null)
      setStagedDocumentToken(null)
      setImportWarnings([])
      setBlockingImageFailures([])
      setImageFailuresReviewed(false)
      setImportSessionId(null)
      setImportAssetManifest(null)
      setImportedImageUrls([])
      setSubmissionToken(window.crypto.randomUUID())
      setShowPreview(false)
    } else {
      setGlobalError(result.error || 'Terjadi kesalahan')
    }
    } catch {
      setGlobalError('Tulisan belum dapat dikirim. Periksa koneksi lalu coba kembali; isi formulir tetap tersedia.')
    }
  }

  const uploadInlineImage = async (file: File) => {
    setIsUploadingImage(true)
    try {
      if (file.size > MAX_WRITING_INLINE_IMAGE_SIZE) return { error: 'Ukuran gambar maksimal 5 MiB.' }
      const contentType = file.type || (file.name.toLowerCase().endsWith('.jpg') || file.name.toLowerCase().endsWith('.jpeg') ? 'image/jpeg' : '')
      const prepared = await prepareWritingInlineImageUploadAction(file.name, contentType, file.size)
      if ('error' in prepared) return { error: prepared.error }
      const payload = new FormData()
      payload.set('file', file)
      payload.set('api_key', prepared.apiKey)
      payload.set('timestamp', String(prepared.params.timestamp))
      payload.set('signature', prepared.signature)
      payload.set('public_id', prepared.params.public_id)
      payload.set('type', prepared.params.type)
      payload.set('overwrite', String(prepared.params.overwrite))
      const response = await fetch(prepared.uploadUrl, { method: 'POST', body: payload })
      const uploaded = await response.json() as { public_id?: string; bytes?: number; error?: { message?: string } }
      if (!response.ok || uploaded.public_id !== prepared.publicId || uploaded.bytes !== file.size) {
        return { error: uploaded.error?.message || 'Gambar gagal disimpan. Silakan coba kembali.' }
      }
      const finalized = await finalizeWritingInlineImageUploadAction(prepared.token)
      return 'error' in finalized ? { error: finalized.error } : { url: finalized.url }
    } catch {
      return { error: 'Gambar gagal diunggah. Periksa koneksi lalu coba kembali.' }
    } finally { setIsUploadingImage(false) }
  }

  if (success) {
    return (
      <Card className="mt-8 border-success/30 bg-success-surface shadow-none">
        <CardContent className="p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success/20 text-success mb-6">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="font-heading text-2xl font-bold text-foreground">Karya Tulis Berhasil Dikirim</h2>
          <p className="mt-2 text-muted max-w-md mx-auto">
            Terima kasih telah berkontribusi. Tulisan Anda akan direview oleh tim redaksi kami sebelum dipublikasikan.
          </p>
          <p className="mx-auto mt-4 w-fit rounded-md bg-surface px-3 py-2 font-mono text-sm font-bold text-primary">{success}</p>
          <Button className="mt-6" variant="primary" onClick={() => setSuccess(null)}>
            Kirim Tulisan Baru
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="mt-8 border-border bg-transparent shadow-none">
      <CardContent className="p-0 sm:p-0">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">

          {globalError && (
            <div className="flex items-center gap-3 rounded-lg bg-destructive/10 p-4 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p className="text-sm font-medium">{globalError}</p>
            </div>
          )}

          <div className="space-y-4 border-t-2 border-accent pt-5">
            <h3 className="font-heading text-xl font-bold text-primary">Identitas Penulis</h3>

            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nama Lengkap" htmlFor="authorName" error={errors.authorName?.message} required>
                <Input id="authorName" {...register('authorName')} disabled={isSubmitting} placeholder="Masukkan nama lengkap Anda" />
              </Field>
              <Field label="Email" htmlFor="authorEmail" error={errors.authorEmail?.message} required>
                <Input id="authorEmail" type="email" {...register('authorEmail')} disabled={isSubmitting} placeholder="contoh@email.com" />
              </Field>
              <Field label="No. WhatsApp (Opsional)" htmlFor="authorWhatsapp" error={errors.authorWhatsapp?.message}>
                <Input id="authorWhatsapp" {...register('authorWhatsapp')} disabled={isSubmitting} placeholder="Contoh: 081234567890" />
              </Field>
              <Field label="Status IKMI" htmlFor="authorStatus" error={errors.authorStatus?.message} required>
                <Controller name="authorStatus" control={control} render={({ field }) => <ListboxSelect id="authorStatus" value={field.value} onValueChange={field.onChange} disabled={isSubmitting} options={[{ value: 'Anggota', label: 'Anggota' }, { value: 'Pengurus', label: 'Pengurus' }]} />} />
              </Field>
              {authorStatus === 'Pengurus' ? <Field label="Unit / Departemen" htmlFor="authorUnit" error={errors.authorUnit?.message} required><Input id="authorUnit" {...register('authorUnit')} disabled={isSubmitting} /></Field> : null}
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-6">
            <h3 className="font-heading text-xl font-bold text-primary">Informasi Tulisan</h3>

            <Field label="Judul Tulisan" htmlFor="title" error={errors.title?.message} required>
              <Input id="title" {...register('title')} disabled={isSubmitting} placeholder="Judul tulisan Anda" />
            </Field>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <label className="text-sm font-medium">Kategori Tulisan <span className="text-destructive">*</span></label>
                <Controller
                  name="category"
                  control={control}
                  render={({ field }) => (
                    <ListboxSelect
                      options={[
                        { value: 'Opini', label: 'Opini' },
                        { value: 'Artikel', label: 'Artikel' },
                        { value: 'Kajian', label: 'Kajian' },
                      ]}
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isSubmitting}
                    />
                  )}
                />
                {errors.category && <p className="text-xs text-destructive mt-1">{errors.category.message}</p>}
              </div>

              <Field label="Topik (Opsional)" htmlFor="topic" error={errors.topic?.message}>
                <Input id="topic" {...register('topic')} disabled={isSubmitting} placeholder="Misal: Teknologi, Keislaman, Sosial" />
              </Field>
            </div>

            <Field label="Ringkasan Pendek (Opsional)" htmlFor="summary" error={errors.summary?.message}>
              <Textarea
                id="summary"
                {...register('summary')}
                disabled={isSubmitting}
                rows={3}
                placeholder="Ringkasan singkat tentang isi tulisan Anda..."
              />
            </Field>

              <Field label="Isi Tulisan" htmlFor="writing-content" error={errors.content?.message} required>
              <Controller
                name="content"
                control={control}
                render={({ field }) => (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-muted">Gunakan heading untuk bagian tulisan; judul artikel diisi pada kolom Judul Tulisan.</p>
                      <Button type="button" variant="secondary" size="sm" aria-pressed={showPreview} onClick={() => setShowPreview((value) => !value)}>
                        {showPreview ? 'Kembali ke editor' : 'Pratinjau tulisan'}
                      </Button>
                    </div>
                    {showPreview ? (
                      <article className="rounded-xl border border-border bg-surface p-5 sm:p-8">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-accent">{previewCategory}</p>
                        <h1 className="mb-3 font-heading text-2xl font-bold leading-tight text-primary sm:text-3xl">{previewTitle || 'Judul tulisan'}</h1>
                        {previewSummary ? <p className="mb-6 border-b border-border pb-5 text-base leading-relaxed text-text-secondary">{previewSummary}</p> : null}
                        {hasMeaningfulArticleContent(field.value) ? <ArticleRenderer content={field.value || ''} title={previewTitle || ''} /> : <p className="text-sm text-muted">Isi tulisan akan tampil di sini setelah ditambahkan.</p>}
                      </article>
                    ) : (
                      <ArticleEditor
                        id="writing-content"
                        value={field.value || ''}
                        onChange={(value) => { field.onChange(value); if (errors.content) clearErrors('content') }}
                        disabled={isSubmitting || isImporting || isUploadingImage}
                        onImageUpload={uploadInlineImage}
                      />
                    )}
                  </div>
                )}
              />
            </Field>
          </div>

          <div className="space-y-4 border-t border-border pt-6">
            <h3 className="font-heading text-xl font-bold text-primary">Naskah Asli (Opsional)</h3>
            <p className="text-sm text-muted mb-2">
              Tulis langsung atau impor <strong>DOCX</strong> ke editor. Naskah asli <strong>DOCX</strong> atau <strong>PDF</strong> dapat dilampirkan sebagai arsip (maksimal <strong>10 MB</strong>); lampiran tidak menggantikan isi editor.
            </p>

            {!file ? (
              <div className="flex justify-center rounded-lg border-2 border-dashed border-border px-6 py-10 transition-colors hover:border-primary/50">
                <div className="text-center">
                  <UploadCloud className="mx-auto h-12 w-12 text-muted" aria-hidden="true" />
                  <div className="mt-4 flex text-sm leading-6 text-muted">
                    <label
                      htmlFor="file-upload"
                      className="relative cursor-pointer rounded-md font-semibold text-primary focus-within:outline-none focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 hover:text-primary/80"
                    >
                      <span>Pilih file</span>
                      <input id="file-upload" name="file-upload" type="file" className="sr-only" onChange={(event) => void handleFileChange(event)} accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={isSubmitting || isImporting || isUploadingDocument || isUploadingImage} />
                    </label>
                    <p className="pl-1">atau drag and drop</p>
                  </div>
                  <p className="text-xs leading-5 text-muted">{isUploadingDocument ? 'Menyimpan dokumen...' : 'DOCX atau PDF (maks. 10 MB, opsional)'}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-border p-4 bg-muted/30">
                <div className="flex items-center space-x-3 truncate">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="truncate">
                    <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                    <p className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {file.name.toLowerCase().endsWith('.docx') ? <Button type="button" variant="secondary" size="sm" onClick={() => void importDocx()} disabled={isSubmitting || isImporting || isUploadingDocument || isUploadingImage}>{isImporting ? 'Mengimpor...' : 'Impor ke editor'}</Button> : null}
                  <Button type="button" variant="ghost" size="icon" aria-label="Hapus lampiran" onClick={() => void removeFile()} disabled={isSubmitting || isImporting || isUploadingDocument || isUploadingImage} className="text-muted hover:text-destructive shrink-0">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
            {importWarnings.length > 0 ? <div className="rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-foreground" role="status"><p className="font-semibold">Catatan impor</p><ul className="mt-2 list-disc space-y-1 pl-5">{importWarnings.map((warning, index) => <li key={warning + '-' + index}>{warning}</li>)}</ul></div> : null}
            {blockingImageFailures.length > 0 ? (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm text-foreground" role="alert">
                <p className="font-semibold text-danger">Gambar DOCX perlu ditinjau sebelum dikirim</p>
                <p className="mt-1 text-text-secondary">Penanda berikut ditempatkan pada posisi gambar di editor. Ganti gambar atau hapus penandanya setelah memutuskan untuk tidak menyertakan gambar tersebut.</p>
                <ul className="mt-3 list-disc space-y-1 pl-5">{blockingImageFailures.map(({ message, marker }) => <li key={marker}>{message}</li>)}</ul>
                <label className="mt-4 flex items-start gap-3 text-text-secondary">
                  <input
                    type="checkbox"
                    checked={imageFailuresReviewed}
                    disabled={hasUnresolvedImageFailureMarkers}
                    onChange={(event) => setImageFailuresReviewed(event.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span>Saya sudah mengganti gambar yang gagal atau menghapus semua penandanya dari naskah.</span>
                </label>
                {hasUnresolvedImageFailureMarkers ? <p className="mt-2 text-xs text-danger">Hapus setiap penanda di editor sebelum mengonfirmasi.</p> : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-start sm:justify-between">
            <label className="mb-5 flex items-start gap-3 text-sm leading-6 text-text-secondary sm:mr-auto sm:max-w-xl">
              <input type="checkbox" value="on" {...register('consent')} className="mt-1 h-5 w-5 shrink-0 accent-primary" />
              <span>Saya berhak mengirim tulisan ini, menyetujui proses penyuntingan, pencantuman nama penulis, dan penggunaan data untuk proses editorial.</span>
            </label>
            {errors.consent ? <p className="text-sm font-medium text-danger" role="alert">{errors.consent.message}</p> : null}
            <Button type="submit" variant="primary" disabled={isSubmitting || isImporting || isUploadingDocument || isUploadingImage || hasUnresolvedImageFailureMarkers || (blockingImageFailures.length > 0 && !imageFailuresReviewed)} size="md" className="w-full sm:w-auto">
              {isSubmitting ? 'Mengirim Tulisan...' : 'Kirim Tulisan'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

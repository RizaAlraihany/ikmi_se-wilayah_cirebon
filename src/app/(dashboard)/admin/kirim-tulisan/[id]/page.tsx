import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowLeft, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ArticleRenderer } from '@/app/(public)/_components/article-renderer'
import { getKaryaTulisReviewDetail } from '@/features/kirim-tulisan/actions'
import { WritingReviewActions } from '../writing-review-actions'
import { KomdigiPageHeader } from '../../_components/komdigi-page-header'

export const metadata: Metadata = { title: 'Tinjau Karya Tulis - Dashboard IKMI' }

const statusTone = {
  SUBMITTED: 'warning', UNDER_REVIEW: 'warning', REVISION_REQUIRED: 'danger', RESUBMITTED: 'warning',
  REJECTED: 'danger', APPROVED: 'success', ARTICLE_DRAFT_CREATED: 'accent', SCHEDULED: 'accent',
  PUBLISHED: 'success', ARCHIVED: 'surface',
} as const

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(value)
}

export default async function KaryaTulisReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const submission = await getKaryaTulisReviewDetail(id)
  if (!submission) notFound()

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <ButtonLink href="/admin/kirim-tulisan" variant="ghost" className="w-fit px-0 hover:bg-transparent">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Kembali ke inbox
      </ButtonLink>

      <KomdigiPageHeader
        title="Tinjau naskah"
        description="Baca isi tulisan dan lampiran sebelum memperbarui status review atau membuat draf publikasi."
        action={<Badge tone={statusTone[submission.status]}>{submission.status.replaceAll('_', ' ')}</Badge>}
      />

      <Card>
        <CardContent className="space-y-5 p-5 md:p-7">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="font-mono text-xs text-text-muted">{submission.submissionNumber}</p>
              <h2 className="mt-2 break-words font-heading text-2xl font-extrabold text-primary">{submission.title}</h2>
              <p className="mt-2 text-sm text-text-secondary">{submission.category ?? 'Tulisan'} · {submission.authorName ?? 'Penulis tidak diketahui'} · {formatDate(submission.createdAt)}</p>
            </div>
            {submission.summary ? <p className="max-w-sm border-l-2 border-accent pl-4 text-sm leading-6 text-text-secondary">{submission.summary}</p> : null}
          </div>

          {submission.reviewNotes ? <aside className="rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm leading-6 text-text-secondary"><p className="font-semibold text-primary">Catatan review sebelumnya</p><p className="mt-1 whitespace-pre-wrap">{submission.reviewNotes}</p></aside> : null}

          <section aria-labelledby="naskah-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 id="naskah-heading" className="font-heading text-lg font-bold text-primary">Isi naskah</h3>
              <span className="text-xs text-text-muted">Pratinjau memakai renderer artikel publik</span>
            </div>
            {submission.content.trim()
              ? <ArticleRenderer content={submission.content} title={submission.title} />
              : <p className="rounded-lg border border-dashed border-border p-5 text-sm leading-6 text-text-secondary">Kiriman ini belum memiliki isi yang dapat ditinjau. Minta penulis mengirim naskah melalui tautan revisi sebelum menyetujui atau membuat draf.</p>}
          </section>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 md:p-6">
          <div>
            <h3 className="font-heading text-lg font-bold text-primary">Dokumen sumber</h3>
            <p className="mt-1 text-sm text-text-secondary">Berkas privat dapat dibuka oleh reviewer yang memiliki akses.</p>
          </div>
          {submission.versions.length
            ? <div className="flex flex-wrap gap-2">{submission.versions.map((version) => <ButtonLink key={version.versionNumber} href={`/api/private/karya-tulis/${submission.id}?version=${version.versionNumber}`} target="_blank" variant="outline" size="sm"><FileText className="h-4 w-4" aria-hidden="true" />{version.originalFilename} · V{version.versionNumber}</ButtonLink>)}</div>
            : <p className="text-sm text-text-muted">Tidak ada dokumen sumber pada kiriman ini.</p>}
          <div className="border-t border-border pt-4"><WritingReviewActions id={submission.id} status={submission.status} articleDraftId={submission.articleDraft?.id} /></div>
        </CardContent>
      </Card>
    </main>
  )
}

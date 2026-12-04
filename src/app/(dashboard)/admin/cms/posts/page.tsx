import { FileText, Import, Plus, Search, Edit, Archive } from 'lucide-react'
import { postQueries } from '@/features/blog/queries'
import { adminPublicationsUrl, normalizePublicationCategory, publicationCategoryFilters } from '@/features/blog/admin-publication-filters'
import { Button, ButtonLink } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { KomdigiPageHeader } from '../../_components/komdigi-page-header'

export default async function AdminPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; category?: string }>
}) {
  const params = await searchParams
  const page = Number(params.page) || 1
  const q = params.q?.trim().slice(0, 160) || ''
  const category = normalizePublicationCategory(params.category)
  const { data: posts, meta } = await postQueries.getPaginatedPosts(page, 10, q, category)

  return (
    <div className="space-y-6">
      <KomdigiPageHeader
        title="Artikel & Publikasi"
        description="Arsip Berita, Opini, Artikel, dan Kajian yang tampil di website publik."
        action={
          <div className="grid grid-cols-3 gap-2 md:flex md:flex-wrap">
            <ButtonLink href="/admin/cms/categories" variant="secondary" className="h-full min-w-0 flex-col gap-1 px-1 py-2 text-center text-xs leading-tight md:flex-row md:gap-2 md:px-5 md:text-sm"><Archive className="h-4 w-4" aria-hidden="true" />Kategori</ButtonLink>
            <ButtonLink href="/admin/cms/posts/import-blogger" variant="secondary" className="h-full min-w-0 flex-col gap-1 px-1 py-2 text-center text-xs leading-tight md:flex-row md:gap-2 md:px-5 md:text-sm"><Import className="h-4 w-4" aria-hidden="true" />Impor Blogger</ButtonLink>
            <ButtonLink href="/admin/cms/posts/create" className="h-full min-w-0 flex-col gap-1 px-1 py-2 text-center text-xs leading-tight md:flex-row md:gap-2 md:px-5 md:text-sm"><Plus className="h-4 w-4" aria-hidden="true" />Tulis Artikel</ButtonLink>
          </div>
        }
      />

      <Card className="glass-subtle shadow-none">
        <CardContent className="space-y-5 p-5">
          <form className="flex flex-col gap-2 sm:flex-row sm:items-center" aria-label="Pencarian publikasi">
            {category ? <input type="hidden" name="category" value={category} /> : null}
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input type="search" name="q" defaultValue={q} maxLength={160} placeholder="Cari judul artikel..." className="pl-11" aria-label="Cari artikel" />
            </div>
            <Button type="submit" variant="secondary">Cari</Button>
          </form>

          <nav aria-label="Filter kategori publikasi">
            <ul className="flex flex-wrap gap-2">
              {publicationCategoryFilters.map((filter) => (
                <li key={filter.slug || 'all'}>
                  <ButtonLink href={adminPublicationsUrl({ q, category: filter.slug })} size="sm" variant={filter.slug === category ? 'primary' : 'secondary'} aria-current={filter.slug === category ? 'page' : undefined} className="px-3">
                    {filter.label}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </nav>

          {posts.length === 0 ? (
            <EmptyState icon={FileText} title={q || category ? "Tidak ada artikel yang cocok" : "Belum ada artikel"} description={q || category ? "Coba kata kunci lain atau pilih Semua." : "Draft dan publikasi yang dibuat departemen akan tampil di sini."} actionHref={q || category ? "/admin/cms/posts" : "/admin/cms/posts/create"} actionLabel={q || category ? "Hapus filter" : "Tulis Artikel"} />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-white/80 md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/60 bg-white/40 text-[10px] uppercase tracking-wider text-text-muted">
                    <tr>
                      {['Judul', 'Penulis', 'Kategori', 'Status', 'Aksi'].map((head) => (
                        <th key={head} className="px-4 py-3 font-semibold">{head}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {posts.map((post) => (
                      <tr key={post.id}>
                        <td className="px-4 py-4">
                          <p className="font-semibold">{post.title}</p>
                        </td>
                        <td className="px-4 py-4 text-muted">{post.authorName || post.author?.name || '-'}</td>
                        <td className="px-4 py-4 text-muted">{post.category?.name || '-'}</td>
                        <td className="px-4 py-4"><Badge tone={post.status === 'PUBLISHED' ? 'success' : post.status === 'ARCHIVED' ? 'surface' : post.status === 'APPROVED' ? 'accent' : 'warning'}>{post.status}</Badge></td>
                        <td className="px-4 py-4 text-right">
                          <ButtonLink href={`/admin/cms/posts/${post.id}`} variant="ghost" size="icon" aria-label={`Edit ${post.title}`}>
                            <Edit className="h-4 w-4" aria-hidden="true" />
                          </ButtonLink>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-3 md:hidden">
                {posts.map((post) => (
                  <Card key={post.id}>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex min-w-0 flex-wrap items-start gap-2">
                        <h3 className="min-w-0 basis-full break-words font-heading font-bold">{post.title}</h3>
                        <Badge tone={post.status === 'PUBLISHED' ? 'success' : post.status === 'ARCHIVED' ? 'surface' : post.status === 'APPROVED' ? 'accent' : 'warning'}>{post.status}</Badge>
                      </div>
                      <p className="text-sm text-muted">{post.authorName || post.author?.name || '-'} · {post.category?.name || '-'}</p>
                      <ButtonLink href={`/admin/cms/posts/${post.id}`} variant="secondary" size="sm">
                        <Edit className="h-4 w-4" aria-hidden="true" />
                        Edit
                      </ButtonLink>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}

          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} q={q} category={category} />
        </CardContent>
      </Card>
    </div>
  )
}

function Pagination({ page, totalPages, total, q, category }: { page: number; totalPages: number; total: number; q?: string; category?: string }) {
  const prevHref = page > 1 ? adminPublicationsUrl({ page: page - 1, q, category }) : '#'
  const nextHref = page < totalPages ? adminPublicationsUrl({ page: page + 1, q, category }) : '#'

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
      <span>Halaman {page} dari {totalPages || 1} ({total} artikel)</span>
      <div className="flex gap-2">
        <ButtonLink href={prevHref} variant="secondary" size="sm" aria-disabled={page <= 1} className={page <= 1 ? 'pointer-events-none opacity-50' : ''}>Sebelumnya</ButtonLink>
        <ButtonLink href={nextHref} variant="secondary" size="sm" aria-disabled={page >= totalPages || totalPages === 0} className={page >= totalPages || totalPages === 0 ? 'pointer-events-none opacity-50' : ''}>Berikutnya</ButtonLink>
      </div>
    </div>
  )
}

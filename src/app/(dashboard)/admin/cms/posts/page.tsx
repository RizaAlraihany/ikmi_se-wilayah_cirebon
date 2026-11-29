import { FileText, Import, Plus, Search, Edit, Archive, Image as ImageIcon } from 'lucide-react'
import { postQueries } from '@/features/blog/queries'
import { ButtonLink } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { KomdigiPageHeader } from '../../_components/komdigi-page-header'

export default async function AdminPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>
}) {
  const params = await searchParams
  const page = Number(params.page) || 1
  const q = params.q || ''
  const { data: posts, meta } = await postQueries.getPaginatedPosts(page, 10, q)

  return (
    <div className="space-y-6">
      <KomdigiPageHeader
        title="Artikel & Publikasi"
        description="Arsip Berita, Opini, Artikel, dan Kajian yang tampil di website publik."
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/cms/categories" variant="secondary"><Archive className="h-4 w-4" aria-hidden="true" />Kategori</ButtonLink>
            <ButtonLink href="/admin/cms/media" variant="secondary"><ImageIcon className="h-4 w-4" aria-hidden="true" />Media</ButtonLink>
            <ButtonLink href="/admin/cms/posts/import-blogger" variant="secondary"><Import className="h-4 w-4" aria-hidden="true" />Import Blogger</ButtonLink>
            <ButtonLink href="/admin/cms/posts/create"><Plus className="h-4 w-4" aria-hidden="true" />Tulis Artikel</ButtonLink>
          </div>
        }
      />

      <Card className="glass-subtle shadow-none">
        <CardContent className="space-y-5 p-5">
          <form className="relative max-w-md">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input name="q" defaultValue={q} placeholder="Cari judul artikel..." className="pl-11" aria-label="Cari artikel" />
          </form>

          {posts.length === 0 ? (
            <EmptyState icon={FileText} title="Belum ada artikel" description="Draft dan publikasi yang dibuat departemen akan tampil di sini." actionHref="/admin/cms/posts/create" actionLabel="Tulis Artikel" />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-white/80 md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/60 bg-white/40 text-[10px] uppercase tracking-wider text-text-muted">
                    <tr>
                      {['Judul', 'Penulis', 'Departemen', 'Status', 'Aksi'].map((head) => (
                        <th key={head} className="px-4 py-3 font-semibold">{head}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {posts.map((post) => (
                      <tr key={post.id}>
                        <td className="px-4 py-4">
                          <p className="font-semibold">{post.title}</p>
                          <p className="mt-1 text-xs text-muted">{post.category?.name || '-'}</p>
                        </td>
                        <td className="px-4 py-4 text-muted">{post.author?.name || '-'}</td>
                        <td className="px-4 py-4 text-muted">{post.author?.department?.name || '-'}</td>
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
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-heading font-bold">{post.title}</h3>
                        <Badge tone={post.status === 'PUBLISHED' ? 'success' : post.status === 'ARCHIVED' ? 'surface' : post.status === 'APPROVED' ? 'accent' : 'warning'}>{post.status}</Badge>
                      </div>
                      <p className="text-sm text-muted">{post.category?.name || '-'} - {post.author?.name || '-'} - {post.author?.department?.name || '-'}</p>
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

          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} q={q} />
        </CardContent>
      </Card>
    </div>
  )
}

function Pagination({ page, totalPages, total, q }: { page: number; totalPages: number; total: number; q?: string }) {
  const prevHref = page > 1 ? `/admin/cms/posts?page=${page - 1}${q ? `&q=${encodeURIComponent(q)}` : ''}` : '#'
  const nextHref = page < totalPages ? `/admin/cms/posts?page=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ''}` : '#'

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

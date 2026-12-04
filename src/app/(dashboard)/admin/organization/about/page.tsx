import { requireOrganizationAccess } from '@/features/organization/access'
import { webConfigQueries } from '@/features/web-config/queries'
import { cabinetConfigKey, getCabinetEditorValues } from '@/features/organization/cabinet'
import { getCurrentStructurePeriod } from '@/features/public/public-structure'
import { AboutContentForm } from './about-content-form'
import { CabinetForm } from '../cabinet-form'

export const metadata = { title: 'CMS Tentang' }

export default async function OrganizationAboutPage() {
  await requireOrganizationAccess('organization.view')
  const [initialContent, initialExtendedContent, activePeriod, publicExtended] = await Promise.all([
    webConfigQueries.getAboutContentForEditor(),
    webConfigQueries.getAboutExtendedContentForEditor(),
    getCurrentStructurePeriod(),
    webConfigQueries.getPublicAboutExtendedContent(),
  ])
  const stored = activePeriod ? await webConfigQueries.getWebConfigByKey(cabinetConfigKey(activePeriod.id)) : null
  const editor = activePeriod ? getCabinetEditorValues(stored?.valueJson, activePeriod, publicExtended?.fallbackCabinet) : null

  return (
    <div className="space-y-6">
      <div className="border-y-2 border-primary bg-surface px-1 py-6 sm:px-5">
        <p className="text-xs font-bold uppercase text-accent">Website Publik</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold text-balance text-primary">CMS Tentang</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-pretty text-text-secondary">Kelola narasi global halaman Tentang dan informasi kabinet pada periode aktif. Pengurus tetap bersumber dari Struktur Pengurus.</p>
      </div>
      {activePeriod && editor ? <CabinetForm key={activePeriod.id} periodId={activePeriod.id} cabinet={editor.cabinet} usesPublicFallback={editor.usesFallback} /> : <section className="border-l-2 border-warning bg-surface-alt px-4 py-3 text-sm leading-6 text-text-secondary">Belum ada periode aktif. Mulai periode dari Pengaturan sebelum mengisi kabinet.</section>}
      <AboutContentForm initialContent={initialContent} initialExtendedContent={initialExtendedContent} />
    </div>
  )
}

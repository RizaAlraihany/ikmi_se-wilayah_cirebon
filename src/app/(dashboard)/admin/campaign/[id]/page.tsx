import { notFound } from 'next/navigation'
import { Alert } from '@/components/ui/alert'
import { getCampaignProgramOptions, getCampaignPublicationOptions, getHomepageBannerById } from '@/features/homepage-banner/queries'
import { BannerForm } from '../_components/banner-form'

export const metadata = {
  title: 'Edit Campaign Banner | Admin Komdigi',
}

interface Props {
  params: Promise<{ id: string }>
}

export default async function EditCampaignPage({ params }: Props) {
  const resolvedParams = await params
  const [banner, programs, publications] = await Promise.all([
    getHomepageBannerById(resolvedParams.id),
    getCampaignProgramOptions(),
    getCampaignPublicationOptions(),
  ])

  if (!banner) {
    notFound()
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-accent">CMS Beranda</p>
        <h1 className="mt-2 font-heading text-2xl font-extrabold text-primary">Edit Banner</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Ubah informasi banner kampanye {banner.internalTitle}.
        </p>
      </div>

      {banner.phase === 'AFTER' && !banner.publicationAvailable ? <Alert tone="warning" title="Publikasi tujuan tidak tersedia">Banner ini tidak ditampilkan di homepage. Pilih publikasi yang masih terbit untuk mengaktifkannya kembali.</Alert> : null}
      <BannerForm banner={banner} programs={programs} publications={publications} />
    </div>
  )
}

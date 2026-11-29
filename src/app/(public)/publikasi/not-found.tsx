import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { GlobalSectionHeader } from '../_components/global-section-header'

export default function PublicationNotFound() {
  return (
    <main className="public-page-root min-h-dvh" id="publication-not-found">
      <section className="public-page-content">
        <div className="public-container max-w-5xl py-16 sm:py-24">
          <p className="public-section-kicker">Arsip Publikasi IKMI</p>
          <div className="mt-6 grid gap-6 border-t border-border pt-8 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] md:gap-10">
            <p className="font-heading text-6xl font-extrabold leading-none tracking-tight text-primary sm:text-7xl" aria-hidden="true">
              404
            </p>
            <div>
              <GlobalSectionHeader
                as="h1"
                eyebrow="Artikel tidak ditemukan"
                title="Tulisan yang kamu cari tidak tersedia."
                description="Alamatnya mungkin berubah atau artikel sudah tidak diterbitkan. Kamu tetap bisa menjelajahi berita, opini, artikel, dan kajian IKMI dari arsip publikasi."
              />
              <Link href="/publikasi" className="public-text-link mt-6 inline-flex">
                Kembali ke publikasi
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

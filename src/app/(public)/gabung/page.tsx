import type { Metadata } from 'next'
import { PublicPageHero } from '../_components/public-page-hero'
import { RegisterForm } from './register-form'
import { webConfigQueries } from '@/features/web-config/queries'

export const metadata: Metadata = {
  title: 'Gabung Bersama IKMI Cirebon',
  description: 'Isi formulir untuk bergabung dan bertumbuh bersama keluarga besar IKMI Cirebon.',
  alternates: { canonical: 'https://ikmicirebon.web.id/gabung' },
}

export default async function JoinPage() {
  const pageHeroes = await webConfigQueries.getPublicPageHeroes()
  const gabungHero = pageHeroes.gabung

  return (
    <main className="public-page-root text-primary">
      <PublicPageHero
        className="join-page-hero"
        items={[{ label: 'Gabung Bersama Kami' }]}
        eyebrow="Keanggotaan IKMI Cirebon"
        title={gabungHero.title}
        lead={gabungHero.lead}
        image={gabungHero.imageUrl}
      />

      <section className="px-4 py-8 sm:px-6 sm:py-10" aria-labelledby="join-form-title">
        <div className="mx-auto max-w-3xl">
          <h2 id="join-form-title" className="sr-only">Formulir bergabung</h2>
          <RegisterForm />
        </div>
      </section>
    </main>
  )
}

import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HeroSlideshow } from '@/app/(public)/_components/hero-slideshow'

const slides = [
  {
    id: 'slide-1',
    desktopImage: 'https://res.cloudinary.com/demo/image/upload/slide-1.webp',
    alt: 'Dokumentasi pertama',
  },
  {
    id: 'slide-2',
    desktopImage: 'https://res.cloudinary.com/demo/image/upload/slide-2.webp',
    alt: 'Dokumentasi kedua',
  },
]

const heroProps = {
  eyebrow: 'IKMI Cirebon',
  title: 'Rumah Kedua Mahasiswa Indramayu',
  description: 'Ruang bertumbuh untuk mahasiswa Indramayu di Cirebon.',
  motto: 'Memayu Ing Jagat',
  primaryCta: { label: 'Lihat agenda', href: '#agenda-bulan-ini' },
  secondaryCta: { label: 'Kenal IKMI', href: '/tentang-kami' },
}

describe('HeroSlideshow', () => {
  it('renders complete editorial identity, actions, and every documentary image', () => {
    render(<HeroSlideshow slides={slides} {...heroProps} />)

    expect(screen.getByRole('heading', { name: heroProps.title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: heroProps.primaryCta.label })).toHaveAttribute('href', '#agenda-bulan-ini')
    expect(screen.getByRole('link', { name: heroProps.secondaryCta.label })).toHaveAttribute('href', '/tentang-kami')
    expect(screen.getByAltText('Dokumentasi pertama')).toBeInTheDocument()
    expect(screen.getByAltText('Dokumentasi kedua')).toBeInTheDocument()
  })

  it('changes the active photo from mobile controls and desktop indicator dots', () => {
    render(<HeroSlideshow slides={slides} {...heroProps} />)
    const images = screen.getAllByRole('img')

    expect(images[0]).toHaveClass('is-active')
    fireEvent.click(screen.getByRole('button', { name: 'Foto berikutnya' }))
    expect(images[1]).toHaveClass('is-active')
    fireEvent.click(screen.getByRole('button', { name: 'Foto sebelumnya' }))
    expect(images[0]).toHaveClass('is-active')
    fireEvent.click(screen.getByRole('button', { name: 'Foto 2' }))
    expect(images[1]).toHaveClass('is-active')
  })

  it('pauses auto-advance when reduced motion is enabled and resumes when it is disabled', () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    let prefersReducedMotion = false
    let onMotionPreferenceChange: ((event: MediaQueryListEvent) => void) | undefined
    const motionPreference = {
      get matches() {
        return prefersReducedMotion
      },
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addEventListener: jest.fn((_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          onMotionPreferenceChange = listener as (event: MediaQueryListEvent) => void
        }
      }),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    } as unknown as MediaQueryList
    const matchMedia = jest.fn(() => motionPreference)
    let unmount: () => void = () => {}

    jest.useFakeTimers()
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia })

    try {
      const view = render(<HeroSlideshow slides={slides} {...heroProps} />)
      unmount = view.unmount
      const images = screen.getAllByRole('img')

      act(() => jest.advanceTimersByTime(5000))
      expect(images[1]).toHaveClass('is-active')

      prefersReducedMotion = true
      act(() => onMotionPreferenceChange?.({ matches: true } as MediaQueryListEvent))
      act(() => jest.advanceTimersByTime(5000))
      expect(images[1]).toHaveClass('is-active')

      prefersReducedMotion = false
      act(() => onMotionPreferenceChange?.({ matches: false } as MediaQueryListEvent))
      act(() => jest.advanceTimersByTime(5000))
      expect(images[0]).toHaveClass('is-active')

      unmount()
      unmount = () => undefined
      expect(motionPreference.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
    } finally {
      unmount()
      jest.useRealTimers()
      if (originalMatchMedia) {
        Object.defineProperty(window, 'matchMedia', originalMatchMedia)
      } else {
        Reflect.deleteProperty(window, 'matchMedia')
      }
    }
  })

  it('omits slider controls when only one photo exists', () => {
    render(<HeroSlideshow slides={slides.slice(0, 1)} {...heroProps} />)
    expect(screen.queryByRole('button', { name: 'Foto berikutnya' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Foto sebelumnya' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Foto 1' })).not.toBeInTheDocument()
  })

  it('keeps stacked mobile and legacy desktop hero layouts without heading truncation', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
    expect(css).toContain('flex-direction: column')
    expect(css).toContain('inset: 0 0 0 35%')
    expect(css).toContain('.home-hero-mobile-controls')
    expect(css).toContain('.home-hero-desktop-controls')
    expect(css).toContain('-webkit-line-clamp: initial !important')
    expect(css).toContain('font-size: clamp(1.85rem, 4.8vw, 3rem) !important;')
    expect(css).toMatch(/#view-beranda \.home-hero-badge--join \{\s*top: auto;\s*bottom: -0\.75rem;/)
  })

  it('preserves the original quick access overlay and keeps mobile photo controls accessible', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
    const start = css.indexOf('/* Keep the home hero and its shortcuts readable')
    expect(start).toBeGreaterThan(-1)
    const narrowHeroRules = css.slice(start, css.indexOf('#view-beranda .hm-split-grid', start))
    expect(narrowHeroRules).toMatch(/@media \(max-width: 767px\)/)
    expect(narrowHeroRules).not.toMatch(/\.home-hero-(?:floating-badges|badge|media-wrapper)/)
    expect(narrowHeroRules).toMatch(/\.home-hero-mobile-controls button\s*\{\s*width: 44px;\s*height: 44px;/)
    expect(css).toMatch(/\.home-hero-floating-badges\s*\{\s*position: absolute;\s*inset: 0;/)
    expect(css).toMatch(/\.home-hero-badge--agenda\s*\{\s*top: -0\.65rem;\s*left: 0\.5rem;/)
    expect(css).toMatch(/\.home-hero-badge--join\s*\{\s*top: 24%;\s*right: -0\.35rem;/)
    expect(css).toMatch(/\.home-hero-badge--publication\s*\{\s*bottom: -0\.65rem;\s*left: 0\.75rem;/)
  })

  it('renders separated floating quick access badges and infinite marquee band', () => {
    const floatingBadges = [
      { id: 'agenda', label: 'Agenda Kegiatan', description: 'Jadwal terdekat', href: '/kegiatan', icon: 'agenda' as const },
      { id: 'join', label: 'Gabung IKMI', description: 'Pendaftaran anggota', href: '/gabung', icon: 'join' as const },
      { id: 'publication', label: 'Publikasi', description: 'Karya ilmiah', href: '/publikasi', icon: 'publication' as const },
    ]
    const departmentLogos = [
      'https://res.cloudinary.com/dsgldeuuy/image/upload/v1781210303/bph_n4damh.png',
      'https://res.cloudinary.com/dsgldeuuy/image/upload/v1781210299/kaderisasi_sfv6xl.png',
    ]

    render(
      <HeroSlideshow
        slides={slides}
        {...heroProps}
        floatingBadges={floatingBadges}
        departmentLogos={departmentLogos}
      />
    )

    // Floating badges rendered as separate links
    expect(screen.getByRole('link', { name: /Agenda Kegiatan/i })).toHaveAttribute('href', '/kegiatan')
    expect(screen.getByRole('link', { name: /Gabung IKMI/i })).toHaveAttribute('href', '/gabung')
    expect(screen.getByRole('link', { name: /Publikasi/i })).toHaveAttribute('href', '/publikasi')

    // Infinite logo marquee band rendered with department logos (logos only)
    expect(screen.getAllByAltText(/Logo Departemen IKMI Cirebon/i).length).toBeGreaterThanOrEqual(1)
  })
})


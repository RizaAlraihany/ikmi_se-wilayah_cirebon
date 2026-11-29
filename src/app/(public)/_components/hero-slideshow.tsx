'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Newspaper, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

export type PublicHeroSlide = {
  id: string
  desktopImage?: string | null
  mobileImage?: string | null
  alt?: string
}

export type HeroFloatingBadge = {
  id: 'agenda' | 'join' | 'publication' | string
  label: string
  description?: string
  href: string
  icon?: 'agenda' | 'join' | 'publication'
}

type HeroAction = { label: string; href: string }

export type HeroSlideshowProps = {
  slides: PublicHeroSlide[]
  eyebrow: string
  title: string
  description: string
  motto: string
  primaryCta: HeroAction
  secondaryCta: HeroAction
  floatingBadges?: HeroFloatingBadge[]
  departmentLogos?: string[]
}

function renderBadgeIcon(icon?: 'agenda' | 'join' | 'publication') {
  switch (icon) {
    case 'agenda':
      return <CalendarDays className="home-hero-badge-svg" aria-hidden="true" />
    case 'join':
      return <UserPlus className="home-hero-badge-svg" aria-hidden="true" />
    case 'publication':
      return <Newspaper className="home-hero-badge-svg" aria-hidden="true" />
    default:
      return null
  }
}

export function HeroSlideshow({
  slides,
  eyebrow,
  title,
  description,
  motto,
  primaryCta,
  secondaryCta,
  floatingBadges,
  departmentLogos,
}: HeroSlideshowProps) {
  const validSlides = useMemo(() => slides.filter((s) => Boolean(s.desktopImage) || Boolean(s.mobileImage)), [slides])
  const [activeIndex, setActiveIndex] = useState(0)
  const multi = validSlides.length > 1
  const goTo = useCallback((idx: number) => setActiveIndex(((idx % validSlides.length) + validSlides.length) % validSlides.length), [validSlides.length])

  useEffect(() => {
    if (!multi) return
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let timer: number | null = null
    const syncAutoAdvance = () => {
      if (mq?.matches) {
        if (timer !== null) window.clearInterval(timer)
        timer = null
        return
      }
      if (timer !== null) return
      timer = window.setInterval(() => setActiveIndex((c) => (c + 1) % validSlides.length), 5000)
    }
    syncAutoAdvance()
    mq?.addEventListener('change', syncAutoAdvance)
    return () => {
      mq?.removeEventListener('change', syncAutoAdvance)
      if (timer !== null) window.clearInterval(timer)
    }
  }, [multi, validSlides.length])

  const marqueeList = useMemo(() => {
    if (!departmentLogos?.length) return []
    return [...departmentLogos, ...departmentLogos, ...departmentLogos, ...departmentLogos]
  }, [departmentLogos])

  if (validSlides.length === 0) {
    return (
      <section id="hero-slider" className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-hero-content">
          <div className="home-hero-copy">
            <p className="home-hero-eyebrow">{eyebrow}</p>
            <h1 id="home-hero-title">{title}</h1>
            <p className="home-hero-description">{description}</p>
            <blockquote className="home-hero-motto"><span aria-hidden="true">&ldquo;</span>{motto}<span aria-hidden="true">&rdquo;</span></blockquote>
            <div className="home-hero-actions">
              <Link href={primaryCta.href} className="home-hero-primary">{primaryCta.label}<ArrowRight aria-hidden="true" /></Link>
              <Link href={secondaryCta.href} className="home-hero-secondary">{secondaryCta.label}<ArrowRight aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="home-hero-media-wrapper">
            <div className="relative w-full overflow-hidden rounded-3xl home-hero-media home-hero-media--empty" aria-hidden="true" />
          </div>
        </div>
      </section>
    )
  }

  return (
    <section id="hero-slider" className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-content">
        <div className="home-hero-copy">
          <p className="home-hero-eyebrow">{eyebrow}</p>
          <h1 id="home-hero-title">{title}</h1>
          <p className="home-hero-description">{description}</p>
          <blockquote className="home-hero-motto"><span aria-hidden="true">&ldquo;</span>{motto}<span aria-hidden="true">&rdquo;</span></blockquote>
          <div className="home-hero-actions">
            <Link href={primaryCta.href} className="home-hero-primary">{primaryCta.label}<ArrowRight aria-hidden="true" /></Link>
            <Link href={secondaryCta.href} className="home-hero-secondary">{secondaryCta.label}<ArrowRight aria-hidden="true" /></Link>
          </div>
        </div>
        <div className="home-hero-media-wrapper">
          <div className="relative w-full overflow-hidden rounded-3xl home-hero-media" aria-label="Dokumentasi IKMI Cirebon">
            <div className="flex w-full h-full transition-transform duration-500 ease-in-out" style={{ transform: `translateX(-${activeIndex * 100}%)` }}>
              {validSlides.map((slide, index) => {
                const image = slide.desktopImage || slide.mobileImage
                return (
                  <div key={slide.id} className="w-full h-full flex-shrink-0 relative">
                        <Image src={image!} alt={slide.alt || `Dokumentasi IKMI Cirebon ${index + 1}`} fill priority={index === 0} sizes="(min-width: 1024px) 62vw, 100vw" className={`w-full h-full object-cover object-center${index === activeIndex ? ' is-active' : ''}`} />
                  </div>
                )
              })}
            </div>
            <span className="home-hero-photo-blend" aria-hidden="true" />
            {multi ? (
              <div className="home-hero-mobile-controls" aria-label="Kontrol foto dokumentasi">
                <button type="button" aria-label="Foto sebelumnya" onClick={() => goTo(activeIndex - 1)}><ArrowLeft aria-hidden="true" /></button>
                <button type="button" aria-label="Foto berikutnya" onClick={() => goTo(activeIndex + 1)}><ArrowRight aria-hidden="true" /></button>
              </div>
            ) : null}
            {multi ? (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 items-center gap-2 z-20 hidden md:flex" aria-label="Navigasi foto dokumentasi">
                {validSlides.map((slide, index) => (
                  <button key={slide.id} type="button" aria-label={`Foto ${index + 1}`} aria-current={index === activeIndex ? 'true' : undefined} onClick={() => goTo(index)} className={index === activeIndex ? 'w-6 h-2 bg-white rounded-full transition-all duration-300' : 'w-2 h-2 bg-white/40 hover:bg-white/70 rounded-full transition-all duration-300'} />
                ))}
              </div>
            ) : null}
          </div>
          {floatingBadges && floatingBadges.length > 0 ? (
            <div className="home-hero-floating-badges" aria-label="Akses cepat">
              {floatingBadges.map((badge) => (
                <Link key={badge.id} href={badge.href} className={`home-hero-badge home-hero-badge--${badge.id}`}>
                  {badge.icon ? <span className={`home-hero-badge-icon home-hero-badge-icon--${badge.id}`}>{renderBadgeIcon(badge.icon)}</span> : null}
                  <span className="home-hero-badge-text">
                    <span className="home-hero-badge-label">{badge.label}</span>
                    {badge.description ? <span className="home-hero-badge-desc">{badge.description}</span> : null}
                  </span>
                  <span className="home-hero-badge-arrow" aria-hidden="true"><ArrowUpRight className="home-hero-badge-arrow-svg" /></span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {marqueeList.length > 0 ? (
        <div className="home-hero-marquee-band" aria-label="Struktur Departemen IKMI Cirebon">
          <div className="home-hero-marquee-track">
            {marqueeList.map((logoUrl, idx) => (
              <div key={`${logoUrl}-${idx}`} className="home-hero-marquee-item">
                <div className="home-hero-marquee-logo-wrap">
                  <Image src={logoUrl} alt="Logo Departemen IKMI Cirebon" width={60} height={60} className="home-hero-marquee-logo" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

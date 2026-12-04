import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChevronDown,
  Clock3,
  FileText,
  Newspaper,
  UserPlus,
  Users,
} from "lucide-react";

import { postQueries } from "@/features/blog/queries";
import { publicationPath } from "@/features/blog/publication-routes";
import { getActivePublicBanners } from "@/features/homepage-banner/queries";
import {
  getPublicAgendaOccurrences,
  selectNearestHomepageAgendas,
} from "@/features/public/public-agenda";
import { webConfigQueries } from "@/features/web-config/queries";
import { defaultWebConfig } from "@/features/web-config/default-config";
import { normalizeHomepageContent } from "@/features/web-config/content-contract";
import { withPublicReadFallback } from "@/features/public/public-read-fallback";
import {
  HeroSlideshow,
  type HeroFloatingBadge,
  type PublicHeroSlide,
} from "./_components/hero-slideshow";

export const dynamic = "force-dynamic";

type UnknownRecord = Record<string, unknown>;




const homeFaqs = [
  {
    question: "Apa itu IKMI Se-Wilayah Cirebon?",
    answer: "IKMI (Ikatan Keluarga Mahasiswa Indramayu) Se-Wilayah Cirebon adalah organisasi kedaerahan mahasiswa asal Indramayu yang menempuh pendidikan di Cirebon. Kami berfungsi sebagai wadah silaturahmi, ruang belajar dan bertumbuh, serta jembatan nyata pengabdian masyarakat guna menghasilkan kader yang kompeten, kritis, dan berkarya nyata.",
    Icon: Users,
  },
  {
    question: "Apa visi dan misi dari organisasi ini?",
    answer: "Napas perjuangan kami berfokus pada dua aspek komitmen integral: keilmuan dan kedaerahan. Melalui landasan falsafah \"Memayu Ing Jagat\", kami berkomitmen merawat persatuan mahasiswa Indramayu, menghidupkan ruang dialektika kritis, serta memberikan kontribusi terbaik demi kemajuan bumi Indramayu tercinta.",
    Icon: Briefcase,
  },
  {
    question: "Kapan organisasi ini didirikan dan bagaimana jajaran pengurus intinya?",
    answer: "IKMI didirikan pada tanggal 1 Desember 1999 sebagai wadah pergerakan intelektual mahasiswa. Secara struktural, roda organisasi IKMI dijalankan secara berkala oleh jajaran Badan Pengurus Harian (BPH) kabinet aktif serta beberapa departemen khusus yang menangani bidang internal, pengembangan potensi, hingga publikasi digital.",
    Icon: Clock3,
  },
  {
    question: "Apa saja program kerja utama tahunan organisasi ini?",
    answer: "IKMI Cirebon menyelenggarakan serangkaian program kerja unggulan tahunan yang dinamis dan berdampak nyata: PRABUMI, IKMI Sosial, IKMI DUGAWE, MAKRAB, CIMANUK & BASKARA, hingga Kunjungan Industri.",
    Icon: CalendarDays,
  },
  {
    question: "Di mana lokasi kantor sekretariat organisasi ini?",
    answer: "Kantor sekretariat resmi IKMI Se-Wilayah Cirebon berlokasi di Komplek Pilang Sari Endah Blok I No. 24, Kabupaten Cirebon. Tempat ini berfungsi sebagai pusat koordinasi administrasi sekaligus rumah bersama bagi seluruh anggota.",
    Icon: Briefcase,
  },
  {
    question: "Siapa yang bisa bergabung dengan IKMI?",
    answer: "Kamu tidak perlu mendaftar dari nol! Berdasarkan aturan dasar organisasi (AD/ART), seluruh mahasiswa aktif asal Kabupaten Indramayu yang sedang menempuh kuliah di wilayah Cirebon secara otomatis adalah anggota biasa IKMI. IKMI adalah rumah bersama kita di perantauan.",
    Icon: Users,
  },
  {
    question: "Bagaimana jika saya ingin menjadi pengurus IKMI?",
    answer: "Untuk kamu yang ingin berkontribusi lebih dalam, mengasah jiwa kepemimpinan, dan mengelola roda organisasi, kamu wajib mengikuti program kaderisasi formal kami yang bernama PRABUMI.",
    Icon: Briefcase,
  },
  {
    question: "Apa itu PRABUMI?",
    answer: "PRABUMI (Penerimaan Anggota Baru IKMI) adalah gerbang kaderisasi resmi sekaligus wadah pembekalan nilai kepemimpinan, pemahaman organisasi, dan tanggung jawab sosial khusus bagi calon pengurus aktif kabinet. Di sini kamu akan dibekali wawasan kepemimpinan dan tanggung jawab sosial untuk daerah.",
    Icon: BookOpen,
  },
  {
    question: "Bagaimana cara mengirim tulisan?",
    answer: "Punya opini, karya sastra, atau liputan menarik? Kamu bisa mengirimkannya lewat menu Kirim Tulisan. Prosesnya kami buat semudah mengunggah tugas kuliah—cukup unggah file dokumen draf tulisanmu (sangat disarankan format .docx) tanpa perlu registrasi akun yang rumit!",
    Icon: FileText,
  },
  {
    question: "Ke mana saya harus menghubungi jika memiliki pertanyaan lain?",
    answer: "Gunakan halaman Kontak untuk melihat kanal resmi organisasi yang sedang dikonfigurasi.",
    Icon: Users,
  },
] as const;

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as UnknownRecord;
}
function readString(
  record: UnknownRecord | null,
  keys: readonly string[],
): string | null {
  if (!record) return null;

  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

function formatDate(value: Date | null | undefined) {
  if (!value) return "Jadwal menyusul";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

function formatDateParts(value: Date) {
  const parts = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).formatToParts(value);

  return {
    day: parts.find((part) => part.type === "day")?.value || "--",
    month:
      parts
        .find((part) => part.type === "month")
        ?.value.replace(".", "")
        .toUpperCase() || "---",
    year: parts.find((part) => part.type === "year")?.value || "----",
  };
}

function formatTimeRange(start: Date, end: Date | null | undefined) {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  });

  const startLabel = formatter.format(start).replace(".", ":");
  const endLabel = end ? formatter.format(end).replace(".", ":") : null;

  return endLabel ? `${startLabel} WIB – ${endLabel} WIB` : `${startLabel} WIB`;
}

function stripHtml(value: string | null | undefined) {
  return value?.replace(/<[^>]+>/g, "").trim() || "";
}

const campaignPhasePresentation = {
  BEFORE: { label: "Akan Datang", className: "is-upcoming" },
  PRA: { label: "Sedang Berjalan", className: "is-live" },
  AFTER: { label: "Selesai", className: "is-completed" },
  GENERAL: { label: "Kegiatan Pilihan", className: "is-upcoming" },
} as const;

export default async function Home() {
  const now = new Date();

  const [campaignsResult, agendasResult, postsResult, homepageContentResult] =
    await Promise.all([
      withPublicReadFallback("homepage.banners", getActivePublicBanners, []),
      withPublicReadFallback("homepage.agendas", getPublicAgendaOccurrences, []),
      withPublicReadFallback("homepage.publications", () => postQueries.getPublishedPosts(4), []),
      withPublicReadFallback(
        "homepage.content",
        () => webConfigQueries.getPublicHomepageContent(),
        normalizeHomepageContent({}),
      ),
    ]);
  const activeCampaigns = campaignsResult.data;
  const agendas = agendasResult.data;
  const posts = postsResult.data;
  const homepageContent = homepageContentResult.data;
  const hasUnavailablePublicData = [
    campaignsResult,
    agendasResult,
    postsResult,
    homepageContentResult,
  ].some((result) => result.unavailable);

  /*
   * Hero sekarang hanya memakai foto dokumentasi.
   * Campaign BEFORE / ONGOING / AFTER tidak lagi mengubah copy hero.
   */
  const heroSlides: PublicHeroSlide[] = homepageContent.hero.images
    .map((url, index) => ({
      id: `hero-photo-${index + 1}`,
      desktopImage: url,
      mobileImage: url,
      alt: `Dokumentasi IKMI Cirebon ${index + 1}`,
    }));


  const aboutImage = homepageContent.profile.imageUrl;
  const aboutImageAlt = homepageContent.profile.imageAlt;

  /*
   * Agenda Beranda mengikuti bulan berjalan di zona waktu Asia/Jakarta.
   * Agenda batal tidak ditampilkan pada ringkasan homepage.
   */
  const nearestAgendas = selectNearestHomepageAgendas(agendas, now);

  const featuredCampaign = activeCampaigns[0] ?? null;
  const campaignRecord = asRecord(featuredCampaign);
  const campaignDesktopImage = readString(campaignRecord, ["desktopImage"]);
  const campaignMobileImage = readString(campaignRecord, ["mobileImage"]);
  const campaignHeadline = readString(campaignRecord, ["headline"]);
  const campaignSupportingText = readString(campaignRecord, ["supportingText"]);
  const campaignCtaLabel = readString(campaignRecord, ["ctaLabel"]);
  const configuredCampaignCtaHref = readString(campaignRecord, ["ctaUrl"]);
  const campaignCtaHref = configuredCampaignCtaHref
    ? /^\/program(?:\/|$)/.test(configuredCampaignCtaHref)
      ? "/kegiatan"
      : configuredCampaignCtaHref
    : featuredCampaign?.program
      ? "/kegiatan"
      : null;
  const campaignPhase = featuredCampaign
    ? campaignPhasePresentation[featuredCampaign.phase]
    : null;

  // Akses cepat floating badges
  const heroFloatingBadges: HeroFloatingBadge[] = [
    {
      id: "agenda",
      label: "Agenda Kegiatan",
      description: "Jadwal & kegiatan terdekat",
      href: "/kegiatan",
      icon: "agenda",
    },
    {
      id: "join",
      label: homepageContent.hero.floatingMenu1Text || "Gabung IKMI",
      description: "Pendaftaran anggota",
      href: homepageContent.hero.floatingMenu1Link || "/gabung",
      icon: "join",
    },
    {
      id: "publication",
      label: homepageContent.hero.floatingMenu2Text || "Publikasi",
      description: "Karya ilmiah & opini",
      href: homepageContent.hero.floatingMenu2Link || "/publikasi",
      icon: "publication",
    },
  ];

  const departmentLogos = defaultWebConfig.landing_hero.departmentLogos;

  return (
    <main id="view-beranda" className="home-page">
      {hasUnavailablePublicData ? (
        <div className="home-data-warning" role="status">
          Sebagian informasi Beranda sedang tidak dapat dimuat. Silakan muat ulang halaman beberapa saat lagi.
        </div>
      ) : null}
      <HeroSlideshow
        slides={heroSlides}
        eyebrow={homepageContent.hero.eyebrow}
        title={homepageContent.hero.title}
        description={homepageContent.hero.subtitle}
        motto="Memayu Ing Jagat"
        primaryCta={{
          label: homepageContent.hero.primaryCtaLabel,
          href: homepageContent.hero.primaryCtaHref,
        }}
        secondaryCta={{
          label: homepageContent.hero.secondaryCtaLabel,
          href: homepageContent.hero.secondaryCtaHref,
        }}
        floatingBadges={heroFloatingBadges}
        departmentLogos={departmentLogos}
      />

      {/* TENTANG */}
      <section
        className="home-profile-section"
        aria-labelledby="home-profile-heading"
      >
        <div className="home-container home-profile-layout">
          <div className="home-profile-copy">
            <p className="home-section-eyebrow">
              <span>TENTANG IKMI</span>
            </p>
            <h2 id="home-profile-heading">{homepageContent.profile.title}</h2>
            <p className="hm-subhead">
              Rumah kedua yang hangat untuk belajar, bersilaturahmi, dan berkolaborasi di tanah rantau.
            </p>

            <div className="home-profile-description">
              <p>
                {homepageContent.profile.description}
              </p>
            </div>

            <blockquote className="home-profile-quote">
              <div className="home-profile-quote-content">
                <span aria-hidden="true" className="home-profile-quote-mark">
                  “
                </span>
                <p className="home-profile-quote-text">Memayu Ing Jagat</p>
              </div>
              <Link href={homepageContent.profile.ctaHref} className="home-profile-quote-link">
                {homepageContent.profile.ctaLabel} <ArrowRight aria-hidden="true" />
              </Link>
            </blockquote>
          </div>

          <div
            className={`home-profile-media${
              aboutImage ? " home-profile-media--with-image" : ""
            }`}
          >
            {aboutImage ? (
              <>
                <Image
                  src={aboutImage}
                  alt={aboutImageAlt}
                  fill
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  className="home-cover-image"
                />
                <span className="home-profile-photo-blend" aria-hidden="true" />
              </>
            ) : (
              <div className="home-profile-placeholder">
                <strong>Ruang dokumentasi IKMI</strong>
                <span>Foto akan diperbarui melalui dashboard.</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* AGENDA DAN KEGIATAN */}
      <section
        className="hm-section hm-agenda-section"
        aria-labelledby="home-activities-heading"
        id="agenda-terdekat"
      >
        <div className="home-container">
          <header className="hm-section-header">
            <div>
              <p className="hm-eyebrow">
                <span>AGENDA DAN KEGIATAN</span>
              </p>
              <h2 id="home-activities-heading">Agenda dan Kegiatan Terdekat</h2>
              <p className="hm-subhead">Dari ruang dialektika yang hangat hingga aksi pengabdian masyarakat—inilah denyut nadi aktivitas kami.</p>
            </div>
          </header>

          <div className="hm-split-grid">
            {/* KIRI — Agenda List */}
            <div className="hm-col-agenda">
              <p className="hm-col-label">Agenda Terdekat</p>

              {nearestAgendas.length ? (
                <ol className="hm-agenda-list" aria-label="Daftar agenda terdekat">
                  {nearestAgendas.map((agenda) => {
                    const date = formatDateParts(agenda.start);

                    return (
                      <li key={agenda.id}>
                        <Link
                          href="/kegiatan"
                          className="hm-agenda-row"
                        >
                          <time
                            dateTime={agenda.start.toISOString()}
                            className="hm-agenda-date"
                          >
                            <strong>{date.day}</strong>
                            <span>{date.month}</span>
                          </time>

                          <span className="hm-agenda-body">
                            <strong>{agenda.name}</strong>
                            <small>
                              <Clock3 aria-hidden="true" />
                              {formatTimeRange(agenda.start, agenda.end)}
                            </small>
                          </span>

                          <ArrowRight
                            className="hm-agenda-arrow"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="hm-empty-row">
                  <CalendarDays aria-hidden="true" />
                  <span>{agendasResult.unavailable ? "Agenda sementara tidak dapat dimuat. Silakan muat ulang halaman." : "Jadwal akan muncul ketika tersedia."}</span>
                </div>
              )}

              <Link href="/kegiatan" className="hm-text-link">
                Lihat Semua Agenda
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>

            <div className="hm-col-program">
              <p className="hm-col-label">Kegiatan Pilihan</p>

              {featuredCampaign && campaignDesktopImage && campaignHeadline && campaignPhase ? (
                <div className="hm-program-card">
                  <div className={`hm-program-media${campaignMobileImage && campaignMobileImage !== campaignDesktopImage ? " hm-program-media--portrait" : ""}`}>
                    <Image
                      src={campaignDesktopImage}
                      alt={campaignHeadline}
                      fill
                      sizes="(min-width: 1024px) 28vw, 100vw"
                      className="hm-cover-img hidden md:block"
                    />
                    <Image
                      src={campaignMobileImage || campaignDesktopImage}
                      alt=""
                      fill
                      sizes="100vw"
                      className="hm-cover-img md:hidden"
                    />
                    <span className={`hm-status-badge hm-status-${campaignPhase.className}`}>
                      {campaignPhase.label}
                    </span>
                  </div>

                  <div className="hm-program-body">
                    <h3>{campaignHeadline}</h3>
                    {campaignSupportingText ? (
                      <p className="hm-program-desc">{campaignSupportingText}</p>
                    ) : null}
                    {campaignCtaHref ? (
                      <Link href={campaignCtaHref} className="hm-text-link">
                        {campaignCtaLabel || "Lihat Kegiatan"}
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="hm-program-card hm-program-card--default">
                  <div className="hm-program-media">
                    <div className="hm-media-empty" aria-hidden="true">
                      <Briefcase aria-hidden="true" />
                    </div>
                    <span className="hm-status-badge hm-status-is-upcoming">
                      Kaderisasi &amp; Aksi
                    </span>
                  </div>

                  <div className="hm-program-body">
                    <h3>Program &amp; Kaderisasi Mahasiswa</h3>
                    <p className="hm-program-desc">
                      Temukan dan ikuti beragam inisiatif intelektual, sosial, dan kaderisasi kepemimpinan IKMI Se-Wilayah Cirebon.
                    </p>
                    <Link href="/kegiatan" className="hm-text-link">
                      Jelajahi Semua Kegiatan
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PUBLIKASI */}
      <section
        className="hm-section hm-pub-section"
        aria-labelledby="publikasi-heading"
      >
        <div className="home-container">
          <header className="hm-section-header hm-pub-header">
            <div>
              <p className="hm-eyebrow">
                <span>PUBLIKASI</span>
              </p>
              <h2 id="publikasi-heading">Publikasi Terbaru</h2>
              <p className="hm-subhead">
                Esai kritis, opini tajam, dan kabar hangat yang kami terbitkan untuk terus merawat tradisi literasi di tanah perantauan.
              </p>
            </div>

            <Link href="/publikasi" className="hm-text-link hm-header-action">
              Lihat Semua Publikasi
              <ArrowRight aria-hidden="true" />
            </Link>
          </header>

          {posts.length ? (
            <div className="hm-pub-clean-grid">
              {/* Hero Article (Kiri) */}
              <Link
                href={publicationPath(posts[0].slug)}
                className="hm-pub-hero"
              >
                <div className="hm-pub-hero-media">
                  {posts[0].thumbnailUrl ? (
                    <Image
                      src={posts[0].thumbnailUrl}
                      alt={posts[0].title}
                      fill
                      sizes="(min-width: 1024px) 50vw, 100vw"
                      className="hm-cover-img"
                    />
                  ) : (
                    <div className="hm-media-empty" aria-hidden="true">
                      <Newspaper aria-hidden="true" />
                    </div>
                  )}
                  <span className="hm-pub-cat">{posts[0].category.name}</span>
                </div>
                <div className="hm-pub-hero-copy">
                  <time className="hm-pub-date">
                    {formatDate(posts[0].publishedAt)}
                  </time>
                  <h3>{posts[0].title}</h3>
                  <p>{posts[0].excerpt || stripHtml(posts[0].content)}</p>
                  <span className="hm-text-link hm-pub-read-more" aria-hidden="true">
                    Baca Selengkapnya
                    <ArrowRight aria-hidden="true" />
                  </span>
                </div>
              </Link>

              {/* Daftar Opini / Artikel (Kanan) */}
              <div className="hm-pub-opini-list">
                {posts.slice(1, 4).map((post) => (
                  <Link
                    key={post.id}
                    href={publicationPath(post.slug)}
                    className="hm-pub-opini-item"
                  >
                    <div className="hm-pub-opini-thumb">
                      {post.thumbnailUrl ? (
                        <Image
                          src={post.thumbnailUrl}
                          alt={post.title}
                          fill
                          sizes="(min-width: 640px) 150px, 100px"
                          className="hm-cover-img"
                        />
                      ) : (
                        <div className="hm-media-empty" aria-hidden="true">
                          <Newspaper aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="hm-pub-opini-body">
                      <div className="hm-pub-opini-top">
                        <span className="hm-pub-item-cat">{post.category.name}</span>
                        <time className="hm-pub-item-date">{formatDate(post.publishedAt)}</time>
                      </div>
                      <h4>{post.title}</h4>
                      <p>{post.excerpt || stripHtml(post.content)}</p>
                      <span className="hm-pub-opini-link" aria-hidden="true">
                        <span>Baca Opini</span>
                        <ArrowRight aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <EmptyEditorial
              title={postsResult.unavailable ? "Publikasi sementara tidak tersedia" : "Belum ada publikasi"}
              description={postsResult.unavailable ? "Kami belum dapat memuat publikasi. Silakan muat ulang halaman beberapa saat lagi." : "Berita, opini, artikel, dan kajian yang terbit akan ditampilkan di sini."}
              actionHref="/publikasi"
              actionLabel="Kunjungi publikasi"
            />
          )}
        </div>
      </section>

      {/* FAQ */}
      <section
        className="hm-section hm-faq-section"
        id="faq"
        aria-labelledby="home-faq-heading"
      >
        <div className="home-container">
          <header className="hm-faq-header-rubric">
            <p className="hm-eyebrow">
              <span>FAQ</span>
            </p>
            <h2 id="home-faq-heading">Pertanyaan yang Sering Ditanyakan</h2>
            <p className="hm-subhead">
              Punya keraguan atau ingin tahu lebih banyak? Temukan rangkuman jawaban cepat tentang IKMI di sini.
            </p>
          </header>

          <div className="hm-faq-open-grid">
            {homeFaqs.map((item, index) => {
              const numStr = (index + 1).toString().padStart(2, "0");

              return (
                <details key={item.question} className="hm-faq-rubric-item">
                  <summary>
                    <div className="hm-faq-q-inline">
                      <span className="hm-faq-rubric-num" aria-hidden="true">
                        {numStr}
                      </span>
                      <span className="hm-faq-q-text">
                        {item.question}
                      </span>
                    </div>
                    <ChevronDown
                      className="hm-faq-chevron"
                      aria-hidden="true"
                    />
                  </summary>

                  <div className="hm-faq-rubric-body">
                    <p className="hm-faq-answer">{item.answer}</p>
                  </div>
                </details>
              );
            })}
          </div>

          <div className="about-reveal about-closing hm-faq-closing" id="gabung">
            <div className="about-closing-icon" aria-hidden="true">
              <UserPlus />
            </div>

            <div>
              <h2>{homepageContent.cta.title}</h2>
              <p>
                {homepageContent.cta.description}
              </p>
            </div>

            <Link
              href={homepageContent.cta.href}
              className="public-text-link about-closing-action"
            >
              {homepageContent.cta.label}
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}



function EmptyEditorial({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  actionHref: string;
  actionLabel: string;
}) {
  return (
    <div className="home-empty-editorial">
      <h3>{title}</h3>
      <p>{description}</p>

      <Link href={actionHref} className="home-text-action">
        {actionLabel}
        <ArrowRight aria-hidden="true" />
      </Link>
    </div>
  );
}

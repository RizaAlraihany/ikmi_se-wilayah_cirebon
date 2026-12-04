import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Megaphone,
  Newspaper,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import { requireAuth } from '@/core/authorization/guards'
import { userQueries } from '@/features/users/queries'
import { postQueries } from '@/features/blog/queries'
import { registrationQueries } from '@/features/registration/queries'
import { prisma } from '@/core/database/prisma'
import { currentActivePeriodOrder } from '@/features/organization/period-selection'
import { cabinetConfigKey, cabinetSchema } from '@/features/organization/cabinet'
import { logRequestError } from '@/core/monitoring/request-error'
import { OverviewActivityChart } from './overview-activity-chart'
import { dashboardOverviewKpiRoles } from '@/core/authorization/dashboard-overview'
import type { DashboardRoleId } from '@/core/auth/roles'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type RoleDashboard = {
  title: string
  subtitle: string
}

const roleDashboards: Record<string, RoleDashboard> = {
  super_admin: {
    title: 'Ringkasan Sistem IKMI',
    subtitle: 'Pantau layanan organisasi dan Komdigi dari satu ruang kerja terotorisasi.',
  },
  admin_komdigi: {
    title: 'Dashboard Komdigi',
    subtitle: 'Kelola konten Beranda, publikasi, media, dan naskah untuk website publik IKMI.',
  },
  admin_organization: {
    title: 'Dashboard Organisasi',
    subtitle: 'Kelola agenda, pendaftaran, struktur, profil organisasi, dan informasi kontak publik.',
  },
}

const roleGroups: Record<'superAdmin' | 'komdigi' | 'organization', readonly DashboardRoleId[]> = {
  superAdmin: ['super_admin'],
  komdigi: ['super_admin', 'admin_komdigi'],
  organization: ['super_admin', 'admin_organization'],
}

export default async function AdminDashboardPage() {
  try {
    return await renderAdminDashboardPage()
  } catch (error) {
    await logRequestError(error, { workflow: 'dashboard.admin.render' })
    throw error
  }
}

async function renderAdminDashboardPage() {
  const actor = await requireAuth()
  const currentUser = await userQueries.getUserById(actor.id)
  const roleId = actor.roleId as DashboardRoleId
  const dashboard = roleDashboards[roleId]
  const departmentLabel = currentUser?.department?.name
  const canManageSystem = roleId === 'super_admin'
  const canAccessOrganization = canManageSystem || roleId === 'admin_organization'
  const canAccessKomdigi = canManageSystem || roleId === 'admin_komdigi'

  const activePeriod = await prisma.period.findFirst({
    where: { status: 'ACTIVE', deletedAt: null },
    orderBy: currentActivePeriodOrder(),
  })
  const [periodMetrics, activeBannerCount] = await Promise.all([
    activePeriod && canAccessOrganization ? getPeriodMetrics(activePeriod.id) : null,
    activePeriod && canAccessKomdigi ? getActiveBannerCount(activePeriod.id) : Promise.resolve(0),
  ])

  const [users, posts, registrations, registrationMetrics, postAnalytics, registrationAnalytics] = await Promise.all([
    canManageSystem ? userQueries.getPaginatedUsers(1, 1) : Promise.resolve({ meta: { total: 0 } }),
    canAccessKomdigi ? postQueries.getPaginatedPosts(1, 1) : Promise.resolve({ meta: { total: 0 } }),
    canAccessOrganization ? registrationQueries.getPaginatedRegistrations(1, 1) : Promise.resolve({ meta: { total: 0 } }),
    canAccessOrganization ? registrationQueries.getDashboardMetrics() : Promise.resolve({ newCount: 0, activeCount: 0, archivedCount: 0 }),
    canAccessKomdigi ? postQueries.getAnalytics() : Promise.resolve(null),
    canAccessOrganization ? registrationQueries.getAnalytics() : Promise.resolve(null),
  ])

  const allKpis = [
    {
      key: 'agendas',
      icon: CalendarDays,
      label: 'Agenda Periode',
      value: periodMetrics?.agendaCount ?? 0,
      trend: activePeriod?.name ?? 'Belum ada periode aktif',
      roles: roleGroups.organization,
    },
    {
      key: 'activities',
      icon: Megaphone,
      label: 'Kegiatan',
      value: periodMetrics?.programCount ?? 0,
      trend: `${periodMetrics?.scheduledProgramCount ?? 0} terjadwal`,
      roles: roleGroups.organization,
    },
    {
      key: 'members',
      icon: Users,
      label: 'Anggota Aktif',
      value: periodMetrics?.activeMemberCount ?? 0,
      trend: 'Data anggota',
      roles: roleGroups.organization,
    },
    {
      key: 'banners',
      icon: Megaphone,
      label: 'Banner Aktif',
      value: activeBannerCount,
      trend: 'CMS Beranda',
      roles: dashboardOverviewKpiRoles.banners,
    },
    {
      key: 'users',
      icon: Users,
      label: 'Akun Dashboard',
      value: users.meta.total,
      trend: 'Aktif',
      roles: roleGroups.superAdmin,
    },
    {
      key: 'registration-new',
      icon: BookOpen,
      label: 'Pendaftar Baru',
      value: registrationMetrics.newCount,
      trend: 'Status NEW',
      roles: roleGroups.organization,
    },
    {
      key: 'registration-active',
      icon: BookOpen,
      label: 'Pendaftar Aktif',
      value: registrationMetrics.activeCount,
      trend: 'Belum diarsipkan',
      roles: roleGroups.organization,
    },
    {
      key: 'registration-archived',
      icon: BookOpen,
      label: 'Pendaftar Diarsipkan',
      value: registrationMetrics.archivedCount,
      trend: 'Soft archive',
      roles: roleGroups.organization,
    },
    {
      key: 'posts',
      icon: Newspaper,
      label: 'Artikel',
      value: posts.meta.total,
      trend: 'CMS',
      roles: roleGroups.komdigi,
    },
  ]

  const visibleKpis = allKpis.filter((kpi) => kpi.roles.includes(roleId))
  const displayKpis = canManageSystem ? visibleKpis : visibleKpis.slice(0, 6)
  // Sections per role
  const dashboardSections = [
    {
      title: 'Komdigi',
      roles: roleGroups.komdigi,
      items: [
        ['Artikel', posts.meta.total],
      ],
    },
    {
      title: 'Operasional Organisasi',
      roles: roleGroups.organization,
      items: [
        ['Pendaftar Baru', registrationMetrics.newCount],
        ['Pendaftar Aktif', registrationMetrics.activeCount],
        ['Pendaftar Diarsipkan', registrationMetrics.archivedCount],
      ],
    },
  ]

  const visibleSections = dashboardSections.filter((section) => section.roles.includes(roleId))
  const compactOrganizationMobile = roleId === 'admin_organization' && !canManageSystem
  const compactKomdigiMobile = roleId === 'admin_komdigi' && !canManageSystem
  const organizationQuickActions = [
    {
      title: 'Agenda',
      description: 'Atur jadwal kegiatan terdekat.',
      href: '/admin/agendas',
      icon: CalendarDays,
      metric: 'Kelola',
    },
    {
      title: 'Anggota',
      description: 'Tinjau pendaftaran keanggotaan.',
      href: '/admin/organization/registrations',
      icon: BookOpen,
      metric: `${registrations.meta.total} data`,
    },
    {
      title: 'Struktur Pengurus',
      description: 'Kelola penugasan pengurus aktif.',
      href: '/admin/organization/structure',
      icon: Users,
      metric: 'Kelola',
    },
    {
      title: 'CMS Tentang',
      description: 'Perbarui riwayat organisasi untuk halaman publik.',
      href: '/admin/organization/about',
      icon: BookOpen,
      metric: 'Kelola',
    },
    {
      title: 'Kontak',
      description: 'Perbarui informasi kontak untuk publik dan footer.',
      href: '/admin/cms/settings',
      icon: Users,
      metric: 'Kelola',
    },
  ]
  const komdigiHeroKpis = allKpis.filter((kpi) => kpi.key === 'posts')
  const organizationHeroKpis = allKpis.filter((kpi) => kpi.key === 'registrations')
  
  const showOrganizationMobileMenu = roleId === 'admin_organization'

  return (
    <div className="dashboard-page">
      <section className="dashboard-hero border-y-2 border-primary bg-surface p-5 md:p-6">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-4">
            <p className="text-xs font-extrabold uppercase text-accent">
              {currentUser?.role?.name ?? 'Dashboard'}
              {departmentLabel ? ` - ${departmentLabel}` : ''}
            </p>
            <div className="space-y-2">
              <h1 className="font-heading text-2xl font-bold leading-tight text-balance text-primary sm:text-3xl">
                {dashboard.title}
              </h1>
              <p className="dashboard-hero-subtitle max-w-2xl text-sm leading-7 text-pretty md:text-base">{dashboard.subtitle}</p>
            </div>
            {compactOrganizationMobile || compactKomdigiMobile ? (
              <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:hidden">
                {(compactKomdigiMobile ? komdigiHeroKpis : organizationHeroKpis).map((kpi) => (
                  <div
                    key={kpi.key}
                    className="flex min-w-0 items-center gap-3 bg-surface p-3"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
                      <kpi.icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-heading text-xl font-extrabold leading-none tabular-nums text-primary">{kpi.value}</p>
                      <p className="mt-1 truncate text-xs font-semibold text-text-secondary">{kpi.label}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {activePeriod ? (
        <section className="grid gap-px overflow-hidden border border-border bg-border sm:grid-cols-3" aria-label="Konteks periode aktif">
          <div className="bg-surface p-4"><p className="text-xs font-bold uppercase text-text-muted">Periode Aktif</p><p className="mt-1 font-heading text-lg font-extrabold text-primary">{activePeriod.name}</p></div>
          <div className="bg-surface p-4"><p className="text-xs font-bold uppercase text-text-muted">Kabinet</p><p className="mt-1 font-heading text-lg font-extrabold text-primary">{activePeriod.cabinetName || 'Belum diisi'}</p></div>
          <div className="bg-surface p-4"><p className="text-xs font-bold uppercase text-text-muted">Status</p><p className="mt-1 font-heading text-lg font-extrabold text-success">{activePeriod.status}</p></div>
        </section>
      ) : null}

      {showOrganizationMobileMenu ? (
        <section className="space-y-3 lg:hidden" aria-labelledby="organization-mobile-menu">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase text-accent">Menu Organisasi</p>
              <h2 id="organization-mobile-menu" className="font-heading text-xl font-extrabold text-balance text-primary">
                Akses cepat harian
              </h2>
            </div>
          </div>
          <div className="divide-y divide-border border-y border-border bg-surface">
            {organizationQuickActions.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex min-h-16 items-center gap-3 px-1 py-3 hover:bg-surface-alt focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-sm font-extrabold text-primary">{item.title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-text-secondary">{item.description}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs font-bold text-accent">{item.metric}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-text-muted group-hover:text-accent" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        </section>
      ) : null}

      <section
        aria-label="Ringkasan data"
        className={compactOrganizationMobile || compactKomdigiMobile
          ? 'hidden border-y border-border bg-surface sm:grid sm:grid-cols-2 xl:grid-cols-3'
          : 'grid border-y border-border bg-surface sm:grid-cols-2 xl:grid-cols-3' + (roleId === 'super_admin' ? ' dashboard-super-admin-kpis' : '')}
      >
        {displayKpis.map((kpi) => (
          <article key={kpi.key} className="flex min-h-28 items-center gap-4 border-b border-border p-5 sm:border-r xl:[&:nth-child(3n)]:border-r-0">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
              <kpi.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="dashboard-kpi-value break-words font-heading text-2xl font-extrabold leading-tight tabular-nums text-primary md:text-3xl">{kpi.value}</p>
              <p className="dashboard-kpi-label text-sm font-semibold text-text-secondary">{kpi.label}</p>
              <p className="dashboard-kpi-detail mt-1 text-xs text-text-muted">{kpi.trend}</p>
            </div>
          </article>
        ))}
      </section>

      {visibleSections.length > 0 ? (
        <section
          className={
            compactOrganizationMobile || compactKomdigiMobile
              ? 'hidden gap-8 md:grid md:grid-cols-2'
              : 'grid gap-8 md:grid-cols-2'
          }
        >
          {visibleSections.map((section) => (
            <article key={section.title} className="border-l-2 border-primary bg-surface px-5 py-4">
              <h2 className="font-heading text-lg font-bold text-balance text-primary">{section.title}</h2>
              <dl className="mt-3 divide-y divide-border">
                  {section.items.map(([label, value]) => (
                    <div
                      key={String(label)}
                      className="flex min-h-12 items-center justify-between gap-3 py-3"
                    >
                      <dt className="min-w-0 text-sm font-medium text-text-secondary">{label}</dt>
                      <dd className="min-w-0 text-right font-heading text-lg font-extrabold tabular-nums text-primary">{value}</dd>
                    </div>
                  ))}
              </dl>
            </article>
          ))}
        </section>
      ) : null}

      {roleId === 'admin_organization' && periodMetrics && activePeriod ? <PeriodSetupSummary periodName={activePeriod.name} metrics={periodMetrics} /> : null}

      <section className="border-t-2 border-primary pt-5">
        <div className="mb-4">
          <p className="text-xs font-bold uppercase text-accent">Tindak lanjut</p>
          <h2 className="font-heading text-xl font-bold text-balance text-primary">Pekerjaan yang perlu diperiksa</h2>
        </div>
        <div className="divide-y divide-border border-y border-border bg-surface">
              {[
                roleGroups.komdigi.includes(roleId) || canManageSystem
                  ? ['Publikasi', `${posts.meta.total} artikel tersedia`]
                  : null,
                roleGroups.organization.includes(roleId) || canManageSystem
                  ? ['Pendaftar baru', `${registrationMetrics.newCount} data baru`]
                  : null,
              ]
                .filter(Boolean)
                .map((item) => {
                  const [title, description] = item as [string, string]
                  return (
                    <div
                      key={title}
                      className="flex min-h-16 items-center justify-between gap-3 px-1 py-3"
                    >
                      <div>
                        <p className="font-semibold text-primary">{title}</p>
                        <p className="text-sm text-text-secondary">{description}</p>
                      </div>
                      <span className="text-xs font-bold text-accent">Periksa</span>
                    </div>
                  )
                })}
              {[
                roleGroups.komdigi.includes(roleId) || canManageSystem,
                roleGroups.organization.includes(roleId) || canManageSystem,
              ].every((v) => !v) ? (
                <div className="flex min-h-16 items-center gap-3 px-1 py-3">
                  <Megaphone className="h-5 w-5 text-accent" aria-hidden="true" />
                  <p className="text-sm font-semibold text-primary">
                    Gunakan navigasi untuk mengakses fitur sesuai role Anda.
                  </p>
                </div>
              ) : null}
        </div>
      </section>

      <OverviewActivityChart
        series={[
          ...(postAnalytics ? [{ label: 'Publikasi', tone: 'primary' as const, points: postAnalytics.monthly.slice(-6) }] : []),
          ...(registrationAnalytics ? [{ label: 'Pendaftar', tone: 'accent' as const, points: registrationAnalytics.slice(-6) }] : []),
        ]}
      />
    </div>
  )
}

async function getPeriodMetrics(periodId: string) {
  const [agendaCount, programCount, scheduledProgramCount, activeMemberCount, structureCount, cabinetConfig] = await Promise.all([
    prisma.agenda.count({ where: { periodId, deletedAt: null } }),
    prisma.program.count({ where: { periodId, deletedAt: null } }),
    prisma.program.count({ where: { periodId, deletedAt: null, plannedStart: { not: null }, plannedEnd: { not: null } } }),
    prisma.member.count({ where: { deletedAt: null, membershipStatus: 'ACTIVE_MEMBER' } }),
    prisma.structureAssignment.count({ where: { periodId, deletedAt: null } }),
    prisma.webConfig.findFirst({ where: { key: cabinetConfigKey(periodId), deletedAt: null }, select: { valueJson: true } }),
  ])
  let cabinetReady = false
  let visionMissionReady = false
  try {
    const parsed = cabinetConfig ? cabinetSchema.safeParse(JSON.parse(cabinetConfig.valueJson)) : null
    cabinetReady = Boolean(parsed?.success && (parsed.data.description || parsed.data.tagline))
    visionMissionReady = Boolean(parsed?.success && parsed.data.vision && parsed.data.missions.length)
  } catch { /* invalid legacy config remains incomplete */ }
  return { agendaCount, programCount, scheduledProgramCount, activeMemberCount, structureCount, cabinetReady, visionMissionReady }
}

async function getActiveBannerCount(periodId: string) {
  return prisma.homepageBanner.count({
    where: { deletedAt: null, program: { is: { periodId, deletedAt: null } } },
  })
}

function PeriodSetupSummary({ periodName, metrics }: { periodName: string; metrics: Awaited<ReturnType<typeof getPeriodMetrics>> }) {
  const rows = [
    ['Kabinet', metrics.cabinetReady ? 'Lengkap' : 'Belum'],
    ['Visi & Misi', metrics.visionMissionReady ? 'Lengkap' : 'Belum'],
    ['Struktur Pengurus', `${metrics.structureCount} orang`],
    ['Kegiatan', `${metrics.programCount}`],
    ['Sudah Dijadwalkan', `${metrics.scheduledProgramCount} / ${metrics.programCount}`],
    ['Agenda', `${metrics.agendaCount}`],
  ]
  return <section className="border-l-2 border-primary bg-surface px-5 py-4"><p className="text-xs font-bold uppercase text-accent">Setup periode</p><h2 className="mt-1 font-heading text-xl font-extrabold text-balance text-primary">{periodName}</h2><dl className="mt-4 divide-y divide-border border-y border-border">{rows.map(([label, value]) => <div key={label} className="flex min-h-11 items-center justify-between gap-4 py-2"><dt className="text-sm text-text-secondary">{label}</dt><dd className="text-sm font-bold tabular-nums text-primary">{value}</dd></div>)}</dl></section>
}

import type { DashboardRoleId } from '@/core/auth/roles'

export const dashboardOverviewKpiRoles: Record<string, readonly DashboardRoleId[]> = {
  banners: ['super_admin', 'admin_komdigi'],
}

export function canSeeDashboardOverviewKpi(
  kpi: keyof typeof dashboardOverviewKpiRoles,
  roleId: string,
) {
  return dashboardOverviewKpiRoles[kpi].includes(roleId as DashboardRoleId)
}

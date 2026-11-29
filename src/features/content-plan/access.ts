import { requireSuperAdmin, requireSuperAdminForUser } from '@/core/authorization/guards'

export async function requireContentPlanActor(userId?: string) {
  return userId ? requireSuperAdminForUser(userId) : requireSuperAdmin()
}

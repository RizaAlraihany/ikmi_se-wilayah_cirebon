import type { Prisma } from '@prisma/client'

/** One deterministic tie-break order for every reader of the active period. */
export function currentActivePeriodOrder(): Prisma.PeriodOrderByWithRelationInput[] {
  return [
    { startDate: 'desc' },
    { updatedAt: 'desc' },
    { id: 'desc' },
  ]
}

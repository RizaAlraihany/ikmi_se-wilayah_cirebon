import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from '@/core/database/prisma'
import { PUBLICATION_CATEGORY_SLUGS } from '@/features/categories/schemas'
import { logRequestError } from '@/core/monitoring/request-error'

export async function getPublicationReadCount(postId: string): Promise<number | null> {
  try {
    const [row] = await prisma.$queryRaw<{ read_count: number }[]> `
      SELECT "read_count" FROM "post_read_totals" WHERE "post_id" = ${postId}
    `
    return row?.read_count ?? 0
  } catch (error) {
    // Keep articles available while the additive migration is not installed.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.meta?.code === '42P01')) {
      await logRequestError(error, { workflow: 'publications.read_count' })
    }
    return null
  }
}

export async function incrementPublicationRead(slug: string): Promise<number | null> {
  const [row] = await prisma.$queryRaw<{ read_count: number }[]> `
    INSERT INTO "post_read_totals" ("post_id", "read_count")
    SELECT post."id", 1
    FROM "posts" post
    JOIN "categories" category ON category."id" = post."category_id"
    WHERE post."slug" = ${slug} AND post."deleted_at" IS NULL AND post."status" = 'PUBLISHED'
      AND category."deleted_at" IS NULL AND category."slug" IN (${Prisma.join(PUBLICATION_CATEGORY_SLUGS)})
    ON CONFLICT ("post_id") DO UPDATE SET "read_count" = "post_read_totals"."read_count" + 1
    RETURNING "read_count"
  `
  return row?.read_count ?? null
}

import { prisma } from '@/core/database/prisma'
import { PostStatus } from '@prisma/client'
import { publicPostSelect } from '@/features/public/public-data'
import { requirePermission } from '@/core/authorization/guards'
import { KOMDIGI_DASHBOARD_ROLE_IDS } from '@/core/auth/roles'
import { ForbiddenError } from '@/core/errors/custom-errors'
import { normalizePublicationCategory } from './admin-publication-filters'
import { PUBLICATION_CATEGORY_SLUGS } from '@/features/categories/schemas'

async function requirePublicationReader() {
  const user = await requirePermission('post.view')
  if (!KOMDIGI_DASHBOARD_ROLE_IDS.includes(user.roleId as (typeof KOMDIGI_DASHBOARD_ROLE_IDS)[number])) {
    throw new ForbiddenError('Publikasi hanya dapat dikelola oleh Admin Komdigi.')
  }
}

export const postQueries = {
  async getPostOwnershipById(id: string) {
    return prisma.post.findFirst({
      where: {
        id,
        deletedAt: null
      },
      include: {
        author: {
          select: {
            id: true,
            departmentId: true
          }
        }
      }
    })
  },

  async getPaginatedPosts(page: number = 1, limit: number = 10, search?: string, category?: string) {
    await requirePublicationReader()
    page = Number.isSafeInteger(page) && page > 0 ? Math.min(page, 1_000_000) : 1
    limit = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 100) : 10
    const skip = (page - 1) * limit

    const categorySlug = normalizePublicationCategory(category)
    const query = search?.trim().slice(0, 160)
    const where = {
      deletedAt: null,
      ...(categorySlug ? { category: { slug: categorySlug, deletedAt: null } } : {}),
      ...(query && {
        OR: [
          { title: { contains: query, mode: 'insensitive' as const } },
        ]
      })
    }

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        include: {
          author: {
            select: { name: true }
          },
          category: true,
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.post.count({ where })
    ])

    return {
      data: posts,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    }
  },

  async getPostForEdit(id: string) {
    await requirePublicationReader()
    return prisma.post.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        author: {
          include: {
            department: true,
            position: true,
          },
        },
        category: true,
        writingSubmission: { select: { id: true, submissionNumber: true } },
      },
    })
  },

  async getPublishedPosts(limit?: number) {
    return prisma.post.findMany({
      where: {
        status: PostStatus.PUBLISHED,
        deletedAt: null,
        category: { deletedAt: null, slug: { in: [...PUBLICATION_CATEGORY_SLUGS] } },
      },
      select: publicPostSelect,
      orderBy: { publishedAt: 'desc' },
      ...(limit ? { take: limit } : {}),
    })
  },

  async getPublishedPostBySlug(slug: string) {
    return prisma.post.findFirst({
      where: {
        slug,
        status: PostStatus.PUBLISHED,
        deletedAt: null,
        category: { deletedAt: null, slug: { in: [...PUBLICATION_CATEGORY_SLUGS] } },
      },
      select: publicPostSelect,
    })
  },

  async getAnalytics() {
    await requirePublicationReader()
    const startOfYear = new Date(new Date().getFullYear(), 0, 1)

    const [
      totalPosts,
      publishedPosts,
      draftPosts,
      byCategory,
      byAuthor,
      monthlyPublications,
    ] = await Promise.all([
      prisma.post.count({ where: { deletedAt: null } }),
      prisma.post.count({ where: { deletedAt: null, status: PostStatus.PUBLISHED } }),
      prisma.post.count({ where: { deletedAt: null, status: PostStatus.DRAFT } }),
      prisma.category.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              posts: {
                where: { deletedAt: null },
              },
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.user.findMany({
        where: {
          deletedAt: null,
          posts: {
            some: {
              deletedAt: null,
            },
          },
        },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              posts: {
                where: { deletedAt: null },
              },
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.post.groupBy({
        by: ['publishedAt'],
        where: {
          deletedAt: null,
          status: PostStatus.PUBLISHED,
          publishedAt: {
            gte: startOfYear,
          },
        },
        _count: {
          id: true,
        },
      }),
    ])

    const monthly = Array.from({ length: 12 }, (_, index) => ({
      month: new Date(new Date().getFullYear(), index, 1).toLocaleDateString('id-ID', { month: 'short' }),
      count: monthlyPublications
        .filter((item) => item.publishedAt && item.publishedAt.getMonth() === index)
        .reduce((total, item) => total + item._count.id, 0),
    }))

    return {
      totalPosts,
      publishedPosts,
      draftPosts,
      byCategory,
      byAuthor,
      monthly,
    }
  }
}

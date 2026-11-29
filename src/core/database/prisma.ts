import { PrismaClient } from '@prisma/client'
import { env } from '../config/env'
import { requestIdLogContext } from '../monitoring/request-error'

const shouldLogQueries = process.env.PRISMA_LOG_QUERIES === 'true'

function createPrismaClient() {
  return new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? shouldLogQueries
          ? ['query', 'error', 'warn']
          : ['error', 'warn']
        : ['error'],
  }).$extends({
    query: {
      auditLog: {
        async create({ args, query }) {
          const requestContext = await requestIdLogContext()
          return query({
            ...args,
            data: { ...args.data, ...requestContext },
          })
        },
      },
    },
  }) as unknown as PrismaClient
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

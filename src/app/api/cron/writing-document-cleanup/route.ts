import { NextResponse } from 'next/server'
import { env } from '@/core/config/env'
import { prisma } from '@/core/database/prisma'
import { logRequestError } from '@/core/monitoring/request-error'
import { cleanupStaleWritingDocuments } from '@/features/kirim-tulisan/writing-document-upload'
import { cleanupStaleWritingInlineImages } from '@/features/kirim-tulisan/writing-inline-image-upload'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request) {
  if (request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const submissions = await prisma.karyaTulis.findMany({
      select: { filePublicId: true, versions: { select: { filePublicId: true } } },
    })
    const protectedPublicIds = submissions.flatMap((submission) => [
      ...(submission.filePublicId ? [submission.filePublicId] : []),
      ...submission.versions.map((version) => version.filePublicId),
    ])
    const [documents, inlineImages] = await Promise.all([
      cleanupStaleWritingDocuments(protectedPublicIds),
      cleanupStaleWritingInlineImages(),
    ])
    return NextResponse.json({ success: true, documents, inlineImages })
  } catch (error) {
    await logRequestError(error, { job: 'cron.writing-document-cleanup' })
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

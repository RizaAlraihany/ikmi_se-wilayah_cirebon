import { letterRepository } from './repository'
import { letterQueries } from './queries'
import { CreateLetterInput, UpdateLetterInput } from './schemas'
import { prisma } from '@/core/database/prisma'
import { SessionUser } from '@/core/authorization/rbac'
import { eventBus } from '@/core/events'
import { requireSuperAdminForUser } from '@/core/authorization/guards'

export const letterService = {
  async generateLetterNumber(type: 'IN' | 'OUT', date: Date): Promise<string> {
    const year = date.getFullYear()
    const latestLetter = await letterQueries.getLatestLetterNumber(type, year)
    
    let nextNum = 1
    if (latestLetter) {
      // Assuming format: 001/IN/IKMI/VI/2026
      const parts = latestLetter.letterNumber.split('/')
      if (parts.length > 0) {
        const lastSequence = parseInt(parts[0], 10)
        if (!isNaN(lastSequence)) {
          nextNum = lastSequence + 1
        }
      }
    }

    const paddedNum = nextNum.toString().padStart(3, '0')
    const romanMonths = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']
    const month = romanMonths[date.getMonth()]
    
    const entity = type === 'IN' ? 'IN' : 'OUT'
    const org = 'BEM-IKMI'

    return `${paddedNum}/${entity}/${org}/${month}/${year}`
  },

  async createLetter(data: CreateLetterInput, user: SessionUser) {
    const actor = await requireSuperAdminForUser(user.id)

    const letter = await prisma.$transaction(async () => {
      const letterNumber = await this.generateLetterNumber(data.type, data.date)
      
      const letter = await letterRepository.create({
        ...data,
        filePublicId: data.filePublicId || undefined,
        letterNumber
      })

      await prisma.auditLog.create({
        data: {
          action: 'CREATE',
          entity: 'Letter',
          entityId: letter.id,
          newData: JSON.stringify(letter),
            userId: actor.id
        }
      })

      return letter
    })

    await eventBus.emit('letter.created', { id: letter.id, type: letter.type, createdBy: actor.id })
    return letter
  },

  async updateLetter(id: string, data: UpdateLetterInput, user: SessionUser) {
    const actor = await requireSuperAdminForUser(user.id)

    const letter = await prisma.letter.findUnique({ where: { id } })
    if (!letter) throw new Error('Surat tidak ditemukan')
    
    return prisma.$transaction(async (tx) => {
      const updated = await tx.letter.update({ where: { id }, data: { ...data, filePublicId: data.filePublicId || letter.filePublicId || undefined } })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          entity: 'Letter',
          entityId: id,
          oldData: JSON.stringify(letter),
          newData: JSON.stringify(updated),
          userId: actor.id
        }
      })
      return updated
    })
  },

  async deleteLetter(id: string, user: SessionUser) {
    const actor = await requireSuperAdminForUser(user.id)

    const letter = await prisma.letter.findUnique({ where: { id } })
    if (!letter) throw new Error('Surat tidak ditemukan')

    return prisma.$transaction(async (tx) => {
      const deleted = await tx.letter.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          updatedBy: actor.id,
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'DELETE',
          entity: 'Letter',
          entityId: id,
          oldData: JSON.stringify(letter),
          userId: actor.id
        }
      })
      return deleted
    })
  }
}

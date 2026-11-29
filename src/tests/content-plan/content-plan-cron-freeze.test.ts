import { readFileSync } from 'node:fs'
import path from 'node:path'

describe('frozen Content Plan broadcast schedule', () => {
  it('does not schedule the legacy monthly WhatsApp broadcast', () => {
    const vercel = JSON.parse(readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')) as {
      crons?: Array<{ path: string; schedule: string }>
    }

    expect(vercel.crons?.some((cron) => cron.path === '/api/cron/wa-content-plan')).toBe(false)
  })
})

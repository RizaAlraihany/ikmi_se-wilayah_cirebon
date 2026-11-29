export function submissionPrefix(now = new Date()) {
  const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(now)
  return `IKMI-KT-${year}`
}

export function nextSubmissionNumber(prefix: string, latest?: string) {
  const current = latest?.startsWith(`${prefix}-`) ? Number(latest.slice(prefix.length + 1)) : 0
  return `${prefix}-${String(Number.isSafeInteger(current) ? current + 1 : 1).padStart(4, '0')}`
}

export function writingSubmissionRateLimit(value = process.env.WRITING_SUBMISSION_LIMIT_PER_HOUR) {
  if (value === undefined || value.trim() === '') return 5
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) {
    throw new Error('WRITING_SUBMISSION_LIMIT_PER_HOUR harus berupa bilangan bulat 1-1000.')
  }
  const limit = Number(normalized)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error('WRITING_SUBMISSION_LIMIT_PER_HOUR harus berupa bilangan bulat 1-1000.')
  }
  return limit
}

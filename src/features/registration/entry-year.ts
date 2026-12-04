/** Infer the cohort using Jakarta's August–July academic year, not calendar year. */
export function suggestRegistrationEntryYear(semester: string, now = new Date()): number | null {
  if (!/^(?:[1-9]|1[0-4])$/.test(semester)) return null
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: 'numeric' }).formatToParts(now)
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  const year = Number(parts.find((part) => part.type === 'year')?.value)
  const academicYearStart = month >= 8 ? year : year - 1
  return academicYearStart - Math.floor((Number(semester) - 1) / 2)
}

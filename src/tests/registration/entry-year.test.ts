import { suggestRegistrationEntryYear } from '@/features/registration/entry-year'

describe('registration entry year', () => {
  it('backs up by one academic year for every pair of semesters', () => {
    const now = new Date('2026-12-04T20:00:00Z')
    expect(suggestRegistrationEntryYear('1', now)).toBe(2026)
    expect(suggestRegistrationEntryYear('2', now)).toBe(2026)
    expect(suggestRegistrationEntryYear('3', now)).toBe(2025)
    expect(suggestRegistrationEntryYear('14', now)).toBe(2020)
  })

  it('starts the academic year in August Jakarta time and leaves other choices manual', () => {
    expect(suggestRegistrationEntryYear('2', new Date('2026-07-31T16:59:59Z'))).toBe(2025)
    expect(suggestRegistrationEntryYear('1', new Date('2026-07-31T17:00:00Z'))).toBe(2026)
    expect(suggestRegistrationEntryYear('Lainnya')).toBeNull()
  })
})

import { getSafeDashboardReturnPath } from '@/features/auth/redirect'

describe('safe dashboard return path', () => {
  it.each([
    ['/admin', '/admin'],
    ['/admin/campaign/pages', '/admin/campaign/pages'],
    ['/admin/cms/posts/post-123?tab=edit', '/admin/cms/posts/post-123'],
    ['/dashboard/profile', '/dashboard/profile'],
  ])('keeps an internal dashboard pathname: %s', (candidate, expected) => {
    expect(getSafeDashboardReturnPath(candidate)).toBe(expected)
  })

  it.each([
    ['https://evil.example/admin', '/admin'],
    ['//evil.example/admin', '/admin'],
    ['/login', '/admin'],
    ['/publikasi', '/admin'],
    ['/\\evil.example/admin', '/admin'],
    ['/admin\u0000/escape', '/admin'],
    [null, '/admin'],
    ['x'.repeat(1025), '/admin'],
  ])('falls back for an unsafe return path', (candidate, expected) => {
    expect(getSafeDashboardReturnPath(candidate)).toBe(expected)
  })
})

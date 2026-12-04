import { readFileSync } from 'node:fs'
import path from 'node:path'

describe('dashboard phone layout', () => {
  const styles = readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8')
  const layout = readFileSync(path.join(process.cwd(), 'src/app/(dashboard)/layout.tsx'), 'utf8')
  const navigation = readFileSync(path.join(process.cwd(), 'src/app/(dashboard)/dashboard-navigation.tsx'), 'utf8')

  it('keeps phone styles scoped to the dashboard and confines wide tables to their pane', () => {
    const mobile = styles.split('/* Shared dashboard sizing for phones;')[1]
    expect(mobile).toContain('@media (max-width: 767px)')
    expect(mobile).toContain('.dashboard-shell .dashboard-main')
    expect(mobile).toContain('overscroll-behavior-inline: contain')
    expect(mobile).toContain('safe-area-inset-bottom')
    expect(mobile).not.toContain('.public-shell')
    expect(layout).toContain('dashboard-topbar-start flex min-w-0')
    expect(navigation).toContain("currentLabel === 'Overview' ? 'Ringkasan' : currentLabel")
  })
})

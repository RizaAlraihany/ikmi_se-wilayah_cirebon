import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('publication detail title typography', () => {
  it('keeps long titles readable at narrow viewport widths', () => {
    const styles = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8')
    const rules = [...styles.matchAll(/\.public-shell main:not\(#view-beranda\) h1\.publication-detail-title\s*\{([^}]*)\}/g)]
    const winningRule = rules.at(-1)?.[1] ?? ''

    expect(winningRule).toMatch(/font-size:\s*clamp\(1\.5rem,\s*4\.8vw,\s*3rem\)\s*!important/)
    expect(winningRule).toMatch(/line-height:\s*1\.1\s*!important/)
    expect(winningRule).not.toMatch(/line-clamp|overflow:\s*hidden|max-height/)
  })
})

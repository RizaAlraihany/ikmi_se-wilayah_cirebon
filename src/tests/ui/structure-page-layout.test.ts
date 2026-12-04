import { readFileSync } from 'node:fs'
import path from 'node:path'

function readSource(filePath: string) {
  return readFileSync(path.join(process.cwd(), filePath), 'utf8')
}

describe('public structure page layout', () => {
  const pageSource = readSource('src/app/(public)/struktur/page.tsx')
  const gridSource = readSource(
    'src/app/(public)/struktur/department-grid.tsx',
  )
  const cardSource = readSource(
    'src/app/(public)/struktur/struktur-card.tsx',
  )
  const cssSource = readSource('src/app/globals.css')
  const globalHeaderSource = readSource(
    'src/app/(public)/_components/global-page-header.tsx',
  )
  const dashboardStructureSource = readSource(
    'src/app/(dashboard)/admin/organization/structure/page.tsx',
  )
  const assignmentOrderSource = readSource(
    'src/app/(dashboard)/admin/organization/structure/assignment-order-form.tsx',
  )

  it('keeps the original public structure information', () => {
    expect(pageSource).toContain('GlobalPageHeader')
    expect(pageSource).toContain('title="Struktur Pengurus"')
    expect(pageSource).toContain('alternates: { canonical: "/struktur" }')
    expect(pageSource).toContain('type: "website"')
    expect(pageSource).toContain(
      'Kenali orang-orang di balik gerak IKMI Se-Wilayah Cirebon.',
    )
    expect(pageSource).toContain('structure-summary')
    expect(pageSource).toMatch(/period\?\.name \?\? ['"]Belum ditetapkan['"]/)
    expect(pageSource).toContain('sortedGroups.length')
    expect(pageSource).toContain('totalOfficerCount')
    expect(cardSource).toContain('<span>{member.unitName}</span>')
  })

  it('uses the Cloudinary department logo set for unit covers', () => {
    expect(pageSource).toContain('logo_Kabinet.png')
    expect(pageSource).toContain('logo_ikmi.png')
    expect(pageSource).toContain('logo_bph.png')
    expect(pageSource).toContain('logo_kaderisasi.png')
    expect(pageSource).toContain('logo_kajian.png')
    expect(pageSource).toContain('logo_psda.png')
    expect(pageSource).toContain('logo_ekotif.png')
    expect(pageSource).toContain('logo_komdigi.png')
    expect(pageSource).toContain('logo_hpm.png')
    expect(gridSource).toContain('department.isLogo ? "Logo" : "Dokumentasi"')
    expect(cssSource).toMatch(/\.structure-unit-photo--logo \{\s*background: #0b3b80;/)
    expect(cssSource).toMatch(/\.structure-unit-photo--logo \.structure-unit-image \{\s*object-fit: contain;/)
  })

  it('keeps the existing organizational diagram structure', () => {
    expect(gridSource).toContain('structure-chart-lead')
    expect(gridSource).toContain('structure-chart-departments--connected')
    expect(gridSource).toContain('structure-chart-node')
    expect(gridSource).toContain('<UnitButton')
  })

  it('keeps the interaction hint visible without overlapping the diagram', () => {
    expect(pageSource).toContain('Lihat detail setiap divisi')
    expect(pageSource).toContain(
      'Pilih foto divisi untuk membuka susunan pengurusnya.',
    )
    expect(pageSource).toContain('className="structure-hint-icon"')
    expect(pageSource).toContain('className="structure-hint-copy"')
    expect(globalHeaderSource.indexOf('{children}')).toBeLessThan(
      globalHeaderSource.lastIndexOf('{aside ?'),
    )
    expect(pageSource.indexOf('className="structure-summary"')).toBeLessThan(
      pageSource.indexOf('className="structure-content"'),
    )
    expect(cssSource).toContain('background: transparent')
    expect(cssSource).toContain('box-shadow: none')
    expect(cssSource).toContain('align-items: center')
    expect(cssSource).toContain('align-self: stretch')
    expect(cssSource).toContain('justify-content: center')
    expect(cssSource).toContain('text-wrap: pretty')
    expect(cssSource).toContain('margin-top: 0')
    expect(cssSource).not.toContain('margin-top: -4.85rem')
  })

  it('places the active-period summary in a responsive liquid-glass card', () => {
    expect(pageSource).toContain('className="structure-page-header"')
    expect(cssSource).toContain('global-page-header__layout--with-aside')
    expect(cssSource).toContain(
      'grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem)',
    )
    expect(cssSource).toContain('rgba(0, 23, 105, 0.28)')
    expect(cssSource).toContain('inset 0 1px 0 rgba(255, 255, 255, 0.24)')
    expect(cssSource).toMatch(
      /backdrop-filter:\s*blur\(var\(--glass-blur-interactive\)\)\s*saturate\(var\(--glass-saturate\)\)/,
    )
  })

  it('provides a labelled, readable officer detail dialog', () => {
    expect(gridSource).toContain(
      'aria-describedby="structure-modal-description"',
    )
    expect(gridSource).toContain('structure-modal-handle')
    expect(cardSource).toContain(
      'aria-label={`${member.name}, ${member.positionName}, ${member.unitName}`}',
    )
  })

  it('lets organization admins set and update officer display order', () => {
    expect(dashboardStructureSource).toContain('sortOrder: true')
    expect(dashboardStructureSource).toContain('<AssignmentOrderForm')
    expect(dashboardStructureSource).toContain('Urutan tampil')
    expect(assignmentOrderSource).toContain('Urutan tampil {memberName}')
    expect(assignmentOrderSource).toContain('updateStructureAssignmentOrderAction')
    expect(assignmentOrderSource).toContain('htmlFor={`assignment-order-${fieldId}`}')
  })
})

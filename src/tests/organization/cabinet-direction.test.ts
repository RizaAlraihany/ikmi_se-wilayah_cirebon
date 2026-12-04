import { getCabinetEditorValues, resolveCabinetDirection } from '@/features/organization/cabinet'
import { defaultWebConfig } from '@/features/web-config/default-config'

describe('CMS Tentang cabinet vision and missions', () => {
  const fallback = { visi: 'Visi publik', misi: [{ description: 'Misi publik pertama' }, 'Misi publik kedua'] }

  it('fills empty CMS fields with the exact direction selected by the public page', () => {
    const editor = getCabinetEditorValues(undefined, { id: 'active' }, fallback)
    const publicDirection = resolveCabinetDirection(null, { id: 'active' }, fallback)
    expect(editor.cabinet.vision).toBe(publicDirection.vision)
    expect(editor.cabinet.missions).toEqual(publicDirection.missions)
    expect(editor.usesFallback).toBe(true)
  })

  it('retains saved values and only fills the missing part', () => {
    const saved = { vision: 'Visi kabinet aktif', tagline: 'Tagline tersimpan', logoUrl: '/images/cabinet.webp' }
    const editor = getCabinetEditorValues(JSON.stringify(saved), null, fallback)
    expect(editor.cabinet).toEqual(expect.objectContaining({ ...saved, missions: ['Misi publik pertama', 'Misi publik kedua'] }))
    expect(editor.usesFallback).toBe(true)
  })

  it('does not substitute defaults for a complete cabinet profile', () => {
    const saved = { vision: 'Visi tersimpan', missions: ['Misi tersimpan'] }
    expect(getCabinetEditorValues(JSON.stringify(saved), null, fallback)).toEqual({
      cabinet: { ...saved, tagline: '', description: '', logoUrl: '' },
      usesFallback: false,
    })
  })

  it('uses site defaults when stored and fallback configuration are unavailable', () => {
    const editor = getCabinetEditorValues('{', null, null)
    const defaults = defaultWebConfig.about_page_extended.fallbackCabinet
    expect(editor.cabinet.vision).toBe(defaults.vision)
    expect(editor.cabinet.missions).toEqual(defaults.missions)
  })
})

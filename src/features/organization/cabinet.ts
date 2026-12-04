import { z } from 'zod'
import { defaultWebConfig } from '@/features/web-config/default-config'
import { isSafeCampaignImageUrl } from '@/features/homepage-banner/domain'

export const cabinetSchema = z.object({
  tagline: z.string().trim().max(200),
  description: z.string().trim().max(2000),
  vision: z.string().trim().min(3).max(2000),
  missions: z.array(z.string().trim().min(3).max(1000)).min(1).max(12),
  logoUrl: z.string().trim().max(2048).refine((value) => !value || isSafeCampaignImageUrl(value), 'URL logo harus berupa gambar lokal atau HTTPS Cloudinary.'),
})
export type CabinetInput = z.infer<typeof cabinetSchema>
export const cabinetConfigKey = (periodId: string) => `cabinet:${periodId}`

type CabinetRecord = Record<string, unknown>

function asCabinetRecord(value: unknown): CabinetRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as CabinetRecord : null
}

function readCabinetText(record: CabinetRecord | null, keys: string[]) {
  for (const key of keys) {
    const value = record?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function readCabinetMissions(record: CabinetRecord | null, keys: string[]) {
  for (const key of keys) {
    const value = record?.[key]
    if (!Array.isArray(value)) continue
    const missions = value
      .map((item: unknown) => typeof item === 'string' ? item : readCabinetText(asCabinetRecord(item), ['description', 'text', 'content', 'value']))
      .map((item) => item?.replace(/\s+/g, ' ').trim())
      .filter((item): item is string => Boolean(item))
    if (missions.length) return missions
  }
  return null
}

export function resolveCabinetDirection(cabinet: unknown, period: unknown, fallbackCabinet: unknown) {
  const stored = asCabinetRecord(cabinet)
  const legacyPeriod = asCabinetRecord(period)
  const fallback = asCabinetRecord(fallbackCabinet)
  const defaults = defaultWebConfig.about_page_extended.fallbackCabinet
  const savedVision = readCabinetText(stored, ['vision', 'visi']) ?? readCabinetText(legacyPeriod, ['vision', 'visi', 'cabinetVision'])
  const savedMissions = readCabinetMissions(stored, ['missions', 'misi']) ?? readCabinetMissions(legacyPeriod, ['missions', 'misi', 'cabinetMissions'])

  return {
    vision: savedVision ?? readCabinetText(fallback, ['vision', 'visi']) ?? defaults.vision,
    missions: savedMissions ?? readCabinetMissions(fallback, ['missions', 'misi']) ?? [...defaults.missions],
    usesFallback: savedVision === null || savedMissions === null,
  }
}

export function getCabinetEditorValues(valueJson: string | undefined, period: unknown, fallbackCabinet: unknown) {
  let stored: CabinetRecord | null = null
  if (valueJson) {
    try {
      stored = asCabinetRecord(JSON.parse(valueJson) as unknown)
    } catch {
      // Keep a readable form when older data contains malformed JSON.
    }
  }
  const { vision, missions, usesFallback } = resolveCabinetDirection(stored, period, fallbackCabinet)
  const logoUrl = readCabinetText(stored, ['logoUrl', 'logo', 'imageUrl'])
  return {
    cabinet: {
      tagline: readCabinetText(stored, ['tagline']) ?? '',
      description: readCabinetText(stored, ['description']) ?? '',
      logoUrl: logoUrl && isSafeCampaignImageUrl(logoUrl) ? logoUrl : '',
      vision,
      missions,
    },
    usesFallback,
  }
}

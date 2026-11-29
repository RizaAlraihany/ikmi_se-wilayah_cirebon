import type { RegStatus } from '@prisma/client'

export const REGISTRATION_STATUS_LABELS: Record<RegStatus, string> = {
  NEW: 'Baru', NEEDS_VERIFICATION: 'Butuh Verifikasi', INCOMPLETE: 'Belum Lengkap', CONTACTED: 'Sudah Dihubungi', VERIFIED: 'Terverifikasi', PRABUMI_PARTICIPANT: 'Peserta PRABUMI', PASSED: 'Lulus', ACTIVE_MEMBER: 'Anggota Aktif', REJECTED: 'Ditolak', INACTIVE: 'Tidak Aktif', ALUMNI: 'Alumni',
}

export const REGISTRATION_STATUS_TONES: Record<RegStatus, 'surface' | 'warning' | 'accent' | 'success' | 'danger'> = {
  NEW: 'surface', NEEDS_VERIFICATION: 'warning', INCOMPLETE: 'warning', CONTACTED: 'accent', VERIFIED: 'accent', PRABUMI_PARTICIPANT: 'accent', PASSED: 'success', ACTIVE_MEMBER: 'success', REJECTED: 'danger', INACTIVE: 'surface', ALUMNI: 'surface',
}

export const REGISTRATION_TRANSITIONS: Record<RegStatus, RegStatus[]> = {
  NEW: ['NEEDS_VERIFICATION', 'CONTACTED', 'REJECTED'], NEEDS_VERIFICATION: ['INCOMPLETE', 'CONTACTED', 'VERIFIED', 'REJECTED'], INCOMPLETE: ['CONTACTED', 'NEEDS_VERIFICATION', 'REJECTED'], CONTACTED: ['NEEDS_VERIFICATION', 'VERIFIED', 'REJECTED'], VERIFIED: ['PRABUMI_PARTICIPANT', 'REJECTED'], PRABUMI_PARTICIPANT: ['PASSED', 'REJECTED'], PASSED: ['ACTIVE_MEMBER', 'REJECTED'], ACTIVE_MEMBER: ['INACTIVE', 'ALUMNI'], REJECTED: [], INACTIVE: ['ACTIVE_MEMBER', 'ALUMNI'], ALUMNI: [],
}

export function canTransitionRegistration(from: RegStatus, to: RegStatus) {
  return REGISTRATION_TRANSITIONS[from]?.includes(to) ?? false
}

export function isRegistrationReference(value: string) {
  return /^REG-\d{4}-\d{4,}$/.test(value)
}

export function registrationSubmitRateLimit(value = process.env.REGISTRATION_SUBMISSION_LIMIT_PER_HOUR) {
  if (value === undefined || value.trim() === '') return 5
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) throw new Error('REGISTRATION_SUBMISSION_LIMIT_PER_HOUR harus berupa bilangan bulat 1-1000.')
  const limit = Number(normalized)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error('REGISTRATION_SUBMISSION_LIMIT_PER_HOUR harus berupa bilangan bulat 1-1000.')
  }
  return limit
}

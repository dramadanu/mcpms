import type { MaterialStatus } from '../types'

// Mirror dari fungsi SQL calc_material_status (database tetap sumber kebenaran).
export function calcStatus(plan: number, actual: number | null, photoRequired: boolean, hasPhoto: boolean): MaterialStatus {
  if (actual === null || Number.isNaN(actual)) return 'NOT_CHECKED'
  if (actual < plan) return 'SHORTAGE'
  if (photoRequired && !hasPhoto) return 'INCOMPLETE'
  if (actual > plan) return 'OVER_QUANTITY'
  return 'CHECKED'
}
export const shortageQty = (plan: number, actual: number | null) => (actual === null ? 0 : Math.max(plan - actual, 0))
export const overQty = (plan: number, actual: number | null) => (actual === null ? 0 : Math.max(actual - plan, 0))

export const fmt = (n: number | null | undefined) =>
  n === null || n === undefined ? '-' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(n)
export const fmtDate = (s: string | null) =>
  s ? new Date(s).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'

import { ageOn } from '@/lib/domain/dates'

/** Stored as father_in_law; shown as Father-in-law. */
export function relationLabel(relation: string): string {
  return (relation.charAt(0).toUpperCase() + relation.slice(1)).replaceAll('_', '-')
}

export function ageLabel(dateOfBirth: string, today: string): string {
  const age = ageOn(dateOfBirth, today)
  if (age < 1) return 'Under 1'
  return age === 1 ? '1 yr' : `${age} yrs`
}

import { z } from 'zod'
import { optionalIndianMobile } from './contact'
import { MAX_LENGTH, optionalBirthDate, requiredText } from './fields'

export const memberRelations = [
  'self',
  'spouse',
  'son',
  'daughter',
  'father',
  'mother',
  'brother',
  'sister',
  'grandfather',
  'grandmother',
  'grandson',
  'granddaughter',
  'father_in_law',
  'mother_in_law',
  'brother_in_law',
  'sister_in_law',
  'son_in_law',
  'daughter_in_law',
  'other',
] as const

/**
 * The consent rule mirrors the family_members_consent_needs_mobile check
 * constraint. The database remains the authority; this exists so the advisor
 * sees a field-level message instead of a raw Postgres 23514.
 */
export const memberInput = z
  .object({
    name: requiredText('Name', MAX_LENGTH.name),
    relation: z.enum(memberRelations, { error: 'Choose a relation.' }),
    // Absent leaves the stored date alone; blank clears it.
    dateOfBirth: optionalBirthDate.optional(),
    mobile: optionalIndianMobile,
    whatsappConsent: z.boolean(),
  })
  .refine((value) => !value.whatsappConsent || value.mobile !== null, {
    message: 'Add a mobile number before recording WhatsApp consent.',
    path: ['whatsappConsent'],
  })

export type MemberInput = z.infer<typeof memberInput>

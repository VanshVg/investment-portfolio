import { describe, expect, it } from 'vitest'
import { withoutSettled } from '@/lib/actions/field-errors'

describe('withoutSettled', () => {
  it('drops the error of a field that changed and keeps the others', () => {
    const errors = { label: 'Required.', mobile: 'Not a number.' }
    expect(withoutSettled(errors, { label: '', mobile: 'x' }, { label: 'LIC' })).toEqual({
      mobile: 'Not a number.',
    })
  })

  it('keeps an error when the field is written back unchanged, as a date field does on blur', () => {
    const errors = { nextDueDate: 'Too early.' }
    expect(withoutSettled(errors, { nextDueDate: '1990-01-01' }, { nextDueDate: '1990-01-01' })).toBe(errors)
  })

  it('looks inside details, so typing one of them leaves the rest alone', () => {
    const errors = { 'details.insured_asset': 'Required.', 'details.policy_type': 'Required.' }
    const before = { details: { sub_category: 'vehicle' } }
    const patch = { details: { sub_category: 'vehicle', insured_asset: 'GJ-05' } }
    expect(withoutSettled(errors, before, patch)).toEqual({ 'details.policy_type': 'Required.' })
  })

  it('drops an error inside a list when the list changes', () => {
    const errors = { 'coveredMembers.1.amount': 'Too large.' }
    expect(withoutSettled(errors, { coveredMembers: [1] }, { coveredMembers: [2] })).toEqual({})
  })

  it.each([
    ['details.premium_paying_term_years', { details: { term_years: 20 } }, { details: { term_years: 30 } }],
    ['details.start_date', { nextDueDate: '2027-01-01' }, { nextDueDate: '2028-01-01' }],
    ['details.insured_asset', { details: { sub_category: 'vehicle' } }, { details: { sub_category: 'health' } }],
    ['whatsappConsent', { mobile: '' }, { mobile: '9' }],
    ['confirmPassword', { newPassword: 'a' }, { newPassword: 'b' }],
  ])('drops %s when the other field its rule reads changes', (key, before, patch) => {
    expect(withoutSettled({ [key]: 'No.' }, before, patch)).toEqual({})
  })
})

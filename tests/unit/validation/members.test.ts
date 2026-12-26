import { describe, expect, it, vi } from 'vitest'
import { memberInput } from '@/lib/validation/members'

const base = { name: 'Rakesh Patel', relation: 'self' as const, mobile: '', whatsappConsent: false }

describe('memberInput', () => {
  it('accepts a member with no mobile and no consent', () => {
    const parsed = memberInput.parse(base)
    expect(parsed.mobile).toBeNull()
    expect(parsed.whatsappConsent).toBe(false)
  })

  it('requires a name', () => {
    expect(memberInput.safeParse({ ...base, name: '   ' }).success).toBe(false)
  })

  it('refuses consent without a mobile number, mirroring the database check', () => {
    const result = memberInput.safeParse({ ...base, whatsappConsent: true })
    expect(result.success).toBe(false)
    const issue = result.error!.issues.find((i) => i.path[0] === 'whatsappConsent')
    expect(issue).toBeDefined()
  })

  it('accepts consent when a mobile number is present', () => {
    const parsed = memberInput.parse({ ...base, mobile: '9876543210', whatsappConsent: true })
    expect(parsed.mobile).toBe('+919876543210')
    expect(parsed.whatsappConsent).toBe(true)
  })
})

describe('date of birth', () => {
  const errorFor = (dateOfBirth: string | null) => {
    const result = memberInput.safeParse({ ...base, dateOfBirth })
    return result.success ? null : result.error.issues[0].message
  }

  it('is optional, and blank is stored as nothing', () => {
    expect(memberInput.parse({ ...base, dateOfBirth: '' }).dateOfBirth).toBeNull()
    expect(memberInput.parse({ ...base, dateOfBirth: null }).dateOfBirth).toBeNull()
  })

  it('accepts someone born before 1950', () => {
    expect(memberInput.parse({ ...base, dateOfBirth: '1938-03-15' }).dateOfBirth).toBe('1938-03-15')
  })

  it('accepts today and refuses tomorrow', () => {
    vi.useFakeTimers({ now: new Date('2026-06-10T06:00:00Z') })
    try {
      expect(errorFor('2026-06-10')).toBeNull()
      expect(errorFor('2026-06-11')).toBe('Date of birth cannot be in the future.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('refuses a mistyped year and a date that does not exist', () => {
    expect(errorFor('0198-03-15')).toBe('Enter a year from 1900 onwards.')
    expect(errorFor('1980-02-31')).toBe('Enter a valid date.')
  })
})

describe('relations', () => {
  it.each(['brother', 'grandmother', 'grandson', 'father_in_law', 'son_in_law', 'daughter_in_law'])(
    'accepts %s',
    (relation) => {
      expect(memberInput.safeParse({ ...base, relation }).success).toBe(true)
    },
  )
})

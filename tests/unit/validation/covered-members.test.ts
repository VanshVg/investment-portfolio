import { describe, expect, it } from 'vitest'
import { holdingInput, MAX_COVERED } from '@/lib/validation/holdings'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const base = {
  memberId: null,
  managedBy: 'self' as const,
  label: 'Star Family Health',
  institution: 'Star Health',
  principalAmount: 500000,
  periodicAmount: 18000,
  nextDueDate: '2027-03-12',
  dueFrequency: 'annual' as const,
  remindersEnabled: true,
  category: 'general_insurance' as const,
}

const health = { sub_category: 'health', insured_asset: 'Family', policy_type: 'Floater' }

const parse = (overrides: Record<string, unknown> = {}, details: Record<string, unknown> = health) =>
  holdingInput.safeParse({ ...base, details, ...overrides })

describe('cover type and covered members', () => {
  it('accepts a health policy with no cover type', () => {
    expect(parse().success).toBe(true)
  })

  it('accepts the three cover types and rejects any other value', () => {
    for (const cover_type of ['individual', 'multi_individual', 'floater']) {
      expect(parse({}, { ...health, cover_type }).success).toBe(true)
    }
    expect(parse({}, { ...health, cover_type: 'family' }).success).toBe(false)
  })

  it('accepts coveredMembers being absent', () => {
    const result = parse()
    expect(result.success).toBe(true)
    expect(result.success && result.data.coveredMembers).toBeUndefined()
  })

  it('normalises covered amounts, blank to null', () => {
    const result = parse({
      coveredMembers: [
        { memberId: uuid(1), amount: '500000' },
        { memberId: uuid(2), amount: '' },
        { memberId: uuid(3), amount: null },
      ],
    })
    expect(result.success && result.data.coveredMembers?.map((c) => c.amount)).toEqual([500000, null, null])
  })

  it('rejects the same member listed twice, naming the repetition', () => {
    const result = parse({
      coveredMembers: [
        { memberId: uuid(1), amount: 500000 },
        { memberId: uuid(1), amount: 500000 },
      ],
    })
    expect(result.success).toBe(false)
    expect(!result.success && result.error.issues[0].message).toBe('The same member is listed more than once.')
    expect(!result.success && result.error.issues[0].path).toEqual(['coveredMembers', 1, 'memberId'])
  })

  it('treats ids differing only in letter case as the same member', () => {
    const lower = '0000000a-0000-4000-8000-00000000000b'
    const result = parse({
      coveredMembers: [
        { memberId: lower, amount: null },
        { memberId: lower.toUpperCase(), amount: null },
      ],
    })
    expect(result.success).toBe(false)
    expect(!result.success && result.error.issues[0].message).toBe('The same member is listed more than once.')
    expect(!result.success && result.error.issues[0].path).toEqual(['coveredMembers', 1, 'memberId'])
  })

  it('rejects more than MAX_COVERED covered members', () => {
    const list = (n: number) => Array.from({ length: n }, (_, i) => ({ memberId: uuid(i + 1), amount: null }))
    expect(parse({ coveredMembers: list(MAX_COVERED) }).success).toBe(true)
    const over = parse({ coveredMembers: list(MAX_COVERED + 1) })
    expect(over.success).toBe(false)
    expect(!over.success && over.error.issues[0].message).toBe(`List at most ${MAX_COVERED} covered members.`)
  })

  it('rejects a covered amount with three decimal places', () => {
    const result = parse({ coveredMembers: [{ memberId: uuid(1), amount: 100.123 }] })
    expect(result.success).toBe(false)
    expect(!result.success && result.error.issues[0].message).toBe('Use at most two decimal places.')
  })

  it('rejects a covered member id that is not a uuid', () => {
    expect(parse({ coveredMembers: [{ memberId: 'abc', amount: null }] }).success).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { holdingInput } from '@/lib/validation/holdings'

const HOLDER = '11111111-1111-4111-8111-111111111111'
const demat = (over: Record<string, unknown> = {}, details: Record<string, unknown> = {}) => ({
  memberId: HOLDER,
  managedBy: 'self',
  label: 'Zerodha',
  institution: '',
  principalAmount: null,
  periodicAmount: null,
  nextDueDate: null,
  dueFrequency: 'one_time',
  remindersEnabled: false,
  category: 'demat',
  ...over,
  details,
})
const problem = (input: unknown) => {
  const result = holdingInput.safeParse(input)
  return result.success
    ? null
    : { path: result.error.issues[0].path.join('.'), message: result.error.issues[0].message }
}

describe('demat accounts', () => {
  it('needs only a company and a holder', () => {
    expect(problem(demat())).toBeNull()
  })

  it('names the company or the holder when either is missing', () => {
    expect(problem(demat({ label: ' ' }))).toEqual({ path: 'label', message: 'Company name is required.' })
    expect(problem(demat({ memberId: null }))).toEqual({
      path: 'memberId',
      message: 'Choose who holds this account.',
    })
  })

  // CDSL numbers are 16 digits; NSDL ones are IN and 14 digits.
  it.each([
    ['1208160012345678', '1208160012345678'],
    ['1208 1600 1234 5678', '1208160012345678'],
    ['in30021412345678', 'IN30021412345678'],
  ])('stores the BO ID %s as %s', (typed, stored) => {
    expect(holdingInput.parse(demat({}, { bo_id: typed })).details).toEqual({ bo_id: stored })
  })

  it('leaves a blank BO ID out', () => {
    expect(holdingInput.parse(demat({}, { bo_id: '  ' })).details).toEqual({})
  })

  it.each(['120816001234567', '12081600123456789', 'AB30021412345678'])('refuses the BO ID %s', (bo_id) => {
    expect(problem(demat({}, { bo_id }))).toEqual({
      path: 'details.bo_id',
      message: 'Enter 16 digits, or IN followed by 14 digits.',
    })
  })

  it.each([
    { principalAmount: 5000 },
    { periodicAmount: 5000 },
    { nextDueDate: '2027-03-15' },
    { dueFrequency: 'annual' },
    { remindersEnabled: true },
  ])('cannot carry an amount, a date or a reminder: %j', (over) => {
    expect(problem(demat(over))).not.toBeNull()
  })
})

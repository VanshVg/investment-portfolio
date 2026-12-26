import { describe, expect, it } from 'vitest'
import { calculatedMaturity, interestPerPayout, investedToDate } from '@/lib/domain/investments'
import { scheduleForFrequency } from '@/lib/domain/due-schedule'

describe('calculatedMaturity', () => {
  const fd = { principal: 100_000, ratePercent: 7, startDate: '2026-01-15', maturityDate: '2031-01-15', payoutType: 'cumulative' }

  it('compounds a cumulative deposit every quarter', () => {
    expect(calculatedMaturity(fd)).toBe(141_478)
  })

  it('adds simple interest for the days after the last full quarter', () => {
    // One quarter: 101750. Then 31 days at 7% on that: 604.93.
    expect(calculatedMaturity({ ...fd, maturityDate: '2026-05-16' })).toBe(102_355)
  })

  it('returns only the principal when the interest is paid out along the way', () => {
    expect(calculatedMaturity({ ...fd, payoutType: 'payout' })).toBe(100_000)
  })

  it.each([
    { principal: null },
    { ratePercent: null },
    { startDate: null },
    { maturityDate: null },
    { payoutType: null },
    { maturityDate: '2026-01-15' },
    { maturityDate: '2025-01-15' },
  ])('has no answer without a full, forward-running term: %j', (gap) => {
    expect(calculatedMaturity({ ...fd, ...gap })).toBeNull()
  })
})

describe('interestPerPayout', () => {
  it.each([
    ['monthly', 583],
    ['quarterly', 1750],
    ['half_yearly', 3500],
    ['annual', 7000],
  ] as const)('pays 7%% on a lakh %s as %i', (frequency, amount) => {
    expect(interestPerPayout(100_000, 7, frequency)).toBe(amount)
  })
})

describe('investedToDate', () => {
  const sip = { invested: 60_000, instalment: 5_000, sipDate: '2026-01-05', asOf: '2026-06-10' }

  it('adds one instalment for each SIP date since the figure was entered', () => {
    expect(investedToDate(sip, '2026-06-10')).toBe(60_000)
    expect(investedToDate(sip, '2026-07-04')).toBe(60_000)
    expect(investedToDate(sip, '2026-07-05')).toBe(65_000)
    expect(investedToDate(sip, '2026-09-30')).toBe(75_000)
  })

  it('takes a figure entered on the SIP date to include that instalment', () => {
    expect(investedToDate({ ...sip, asOf: '2026-07-05' }, '2026-07-05')).toBe(60_000)
  })

  it('adds nothing before the first SIP date', () => {
    expect(investedToDate({ ...sip, sipDate: '2026-09-05' }, '2026-08-31')).toBe(60_000)
  })

  it('keeps a month-end SIP at month end', () => {
    expect(investedToDate({ ...sip, sipDate: '2026-01-31', asOf: '2026-02-01' }, '2026-02-28')).toBe(65_000)
  })

  it.each([{ instalment: null }, { sipDate: null }, { asOf: null }])(
    'leaves the figure as entered when it cannot tell what to add: %j',
    (gap) => {
      expect(investedToDate({ ...sip, ...gap }, '2027-01-01')).toBe(60_000)
    },
  )

  it('does not invent a total when none was entered', () => {
    expect(investedToDate({ ...sip, invested: null }, '2027-01-01')).toBeNull()
  })
})

describe('scheduleForFrequency', () => {
  const renewed = { anchorDueDate: '2024-01-15', nextDueDate: '2027-01-15' }

  it('keeps a renewed policy on its current date when it becomes one-time', () => {
    expect(scheduleForFrequency(renewed, 'one_time')).toEqual({
      anchorDueDate: '2027-01-15',
      nextDueDate: '2027-01-15',
    })
  })

  it('keeps the current month when monthly becomes yearly', () => {
    const monthly = { anchorDueDate: '2026-01-15', nextDueDate: '2026-04-15' }
    expect(scheduleForFrequency(monthly, 'annual')).toEqual({
      anchorDueDate: '2026-04-15',
      nextDueDate: '2026-04-15',
    })
  })

  it('leaves the anchor alone when the date still fits, so month-end survives', () => {
    const monthEnd = { anchorDueDate: '2026-01-31', nextDueDate: '2027-01-31' }
    expect(scheduleForFrequency(monthEnd, 'monthly')).toBeNull()
  })

  it('has nothing to move when there is no due date', () => {
    expect(scheduleForFrequency({ anchorDueDate: null, nextDueDate: null }, 'annual')).toBeNull()
  })
})

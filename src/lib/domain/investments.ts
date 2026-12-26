import { addMonths, differenceInCalendarDays, differenceInMonths } from 'date-fns'
import { fromISODate } from './dates'
import { dueDatesBetween } from './due-schedule'
import { MONTHS_PER_STEP, type DueFrequency } from './due-dates'

/**
 * What a deposit pays on its maturity date, in whole rupees, or null when the
 * terms are not all known.
 *
 * A cumulative deposit compounds quarterly, the usual rule for Indian bank
 * deposits, with simple interest for the days after the last full quarter. One
 * that pays its interest out along the way returns the principal alone. Some
 * bonds and company deposits compound yearly instead, and read slightly high.
 */
export function calculatedMaturity(terms: {
  principal: number | null
  ratePercent: number | null
  startDate: string | null
  maturityDate: string | null
  payoutType: string | null
}): number | null {
  const { principal, ratePercent, startDate, maturityDate, payoutType } = terms
  if (principal === null || ratePercent === null || !startDate || !maturityDate) return null
  const start = fromISODate(startDate)
  const end = fromISODate(maturityDate)
  if (!start || !end || end.getTime() <= start.getTime()) return null

  if (payoutType === 'payout') return Math.round(principal)
  if (payoutType !== 'cumulative') return null

  const rate = ratePercent / 100
  const quarters = Math.floor(differenceInMonths(end, start) / 3)
  const oddDays = differenceInCalendarDays(end, addMonths(start, quarters * 3))
  return Math.round(principal * (1 + rate / 4) ** quarters * (1 + (rate * oddDays) / 365))
}

/** One interest payment, in whole rupees. */
export function interestPerPayout(
  principal: number,
  ratePercent: number,
  frequency: Exclude<DueFrequency, 'one_time'>,
): number {
  return Math.round((principal * ratePercent * MONTHS_PER_STEP[frequency]) / 1200)
}

/**
 * The total put into a SIP by `today`: the figure the advisor entered, plus an
 * instalment for each SIP date since the day it was entered.
 *
 * Worked out when it is read rather than written by a daily job, so it cannot
 * add an instalment twice or miss one. A figure entered on a SIP date is taken
 * to include that day's instalment.
 */
export function investedToDate(
  sip: {
    invested: number | null
    instalment: number | null
    sipDate: string | null
    asOf: string | null
  },
  today: string,
): number | null {
  const { invested, instalment, sipDate, asOf } = sip
  if (invested === null || instalment === null || !sipDate || !asOf) return invested
  const paid = dueDatesBetween(sipDate, 'monthly', asOf, today).filter((date) => date > asOf)
  return invested + instalment * paid.length
}

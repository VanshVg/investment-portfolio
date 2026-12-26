import { afterEach, describe, expect, it } from 'vitest'
import { ageOn, formatDMY, parseDMY, toISODate, todayInIndia, describeDMYProblem } from '@/lib/domain/dates'

describe('formatDMY', () => {
  it('renders Indian day-month-year order', () => {
    expect(formatDMY('2026-09-04')).toBe('04-09-2026')
    expect(formatDMY(new Date(2027, 0, 31))).toBe('31-01-2027')
  })

  it('renders an em dash for a missing date', () => {
    expect(formatDMY(null)).toBe('No date')
    expect(formatDMY(undefined)).toBe('No date')
  })
})

describe('parseDMY', () => {
  it('reads day-month-year input', () => {
    expect(toISODate(parseDMY('04-09-2026')!)).toBe('2026-09-04')
  })

  it('rejects malformed and impossible dates', () => {
    expect(parseDMY('2026-09-04')).toBeNull()
    expect(parseDMY('31-02-2026')).toBeNull()
    expect(parseDMY('not a date')).toBeNull()
  })
})

describe('todayInIndia', () => {
  const hostTimeZone = process.env.TZ

  afterEach(() => {
    if (hostTimeZone === undefined) delete process.env.TZ
    else process.env.TZ = hostTimeZone
  })

  // Production runs in UTC and development in IST, so every expectation is
  // checked under both, plus a zone on the far side of UTC. Node re-reads TZ
  // on assignment, so this changes what Date's local-time methods return.
  const HOST_ZONES = ['UTC', 'Asia/Kolkata', 'America/Los_Angeles']

  const CASES: Array<[instant: string, expected: string, why: string]> = [
    ['2026-09-19T18:29:59Z', '2026-09-19', 'one second before IST midnight'],
    ['2026-09-19T18:30:00Z', '2026-09-20', 'IST midnight exactly'],
    ['2026-09-19T19:00:00Z', '2026-09-20', '00:30 IST, while the UTC date is still the 19th'],
    ['2026-09-19T23:59:59Z', '2026-09-20', '05:29:59 IST, the last second the UTC date lags'],
    ['2026-09-20T00:00:00Z', '2026-09-20', '05:30 IST, where the UTC date catches up'],
    ['2026-12-31T18:30:00Z', '2027-01-01', 'IST midnight on New Year, crossing the year'],
  ]

  for (const zone of HOST_ZONES) {
    for (const [instant, expected, why] of CASES) {
      it(`names ${expected} at ${instant} (${why}) on a host in ${zone}`, () => {
        process.env.TZ = zone
        expect(todayInIndia(new Date(instant))).toBe(expected)
      })
    }
  }
})

describe('describeDMYProblem', () => {
  it.each([
    ['15-03-2027', null],
    ['29-02-2028', null],
    ['', null],
    ['15/03/2027', 'Use DD-MM-YYYY.'],
    ['1-3-2027', 'Use DD-MM-YYYY.'],
    ['31-02-2027', 'That date does not exist.'],
    ['29-02-2027', 'That date does not exist.'],
    ['15-03-0202', 'Enter a year between 1950 and 2100.'],
    ['15-03-2101', 'Enter a year between 1950 and 2100.'],
  ])('%j -> %j', (text, problem) => {
    expect(describeDMYProblem(text)).toBe(problem)
  })
})

describe('describeDMYProblem with a range of its own', () => {
  it('accepts a birth year the default range would refuse', () => {
    expect(describeDMYProblem('15-03-1938', { earliest: 1900, latest: 2026 })).toBeNull()
  })

  it('names the range it was given', () => {
    expect(describeDMYProblem('15-03-2027', { earliest: 1900, latest: 2026 })).toBe(
      'Enter a year between 1900 and 2026.',
    )
  })
})

describe('ageOn', () => {
  it.each([
    ['1980-03-15', '2026-03-14', 45],
    ['1980-03-15', '2026-03-15', 46],
    ['1980-12-31', '2026-01-01', 45],
    ['2026-01-01', '2026-06-01', 0],
    // Born on a leap day: a year older from 1 March in an ordinary year.
    ['2004-02-29', '2027-02-28', 22],
    ['2004-02-29', '2027-03-01', 23],
  ])('born %s is, on %s, %i', (born, today, age) => {
    expect(ageOn(born, today)).toBe(age)
  })
})

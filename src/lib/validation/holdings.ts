import { z } from 'zod'
import {
  amountRules,
  isoDateRules,
  MAX_LENGTH,
  optionalDetailAmount,
  optionalDetailText,
  optionalText,
  optionalYears,
  requiredDetailAmount,
  requiredText,
} from './fields'

/** Storage format is always ISO yyyy-mm-dd; DD-MM-YYYY exists only in the UI. */
const isoDate = z.string().superRefine(isoDateRules)

// maturity_date was removed: nothing in the UI, seed script, or importer ever
// wrote it (life cover doesn't mature the way an FD does — its renewal date
// already lives in next_due_date), and .strict() makes a field cheap to drop
// now and expensive to add back once real rows exist. If a real need for a
// separate maturity date on life policies shows up, re-add it here with a
// writer and an allowlist entry (see tests/unit/components/error-slots.test.tsx)
// rather than leaving it silently unused again.
export const lifeInsuranceDetails = z
  .object({
    policy_number: optionalDetailText(MAX_LENGTH.code),
    plan_type: optionalDetailText(MAX_LENGTH.short),
    // The policy term. Kept under its original key so rows saved before the
    // premium paying term existed still open and save.
    term_years: optionalYears('Policy term', 1, 100),
    premium_paying_term_years: optionalYears('Premium paying term', 1, 100),
  })
  .strict()
  .refine(
    (value) =>
      value.term_years === undefined ||
      value.premium_paying_term_years === undefined ||
      value.premium_paying_term_years <= value.term_years,
    {
      message: 'Premium paying term cannot be longer than the policy term.',
      path: ['premium_paying_term_years'],
    },
  )

const generalSubCategory = z.enum(['health', 'vehicle', 'other'], { error: 'Choose a category.' })

export const generalInsuranceDetails = z
  .object({
    sub_category: generalSubCategory,
    // Required below for everything but health, which insures people. Still a
    // key on health rows, so ones saved before that change remain valid.
    insured_asset: optionalDetailText(MAX_LENGTH.name),
    policy_type: requiredText('Policy type', MAX_LENGTH.short),
    policy_number: optionalDetailText(MAX_LENGTH.code),
    // Optional: health rows saved before this field existed carry no such key.
    cover_type: z
      .enum(['individual', 'multi_individual', 'floater'], { error: 'Choose a cover type.' })
      .optional(),
  })
  .strict()
  .refine((value) => value.sub_category === 'health' || Boolean(value.insured_asset), {
    message: 'Insured asset is required.',
    path: ['insured_asset'],
    // A refinement normally waits until every field is valid, which would
    // hold this message back until the policy type was filled in. It needs
    // only a valid category, and an asset not already rejected as too long.
    when: ({ value, issues }) =>
      generalSubCategory.safeParse((value as { sub_category?: unknown } | null)?.sub_category).success &&
      !issues.some((issue) => issue.path?.[0] === 'insured_asset'),
  })

export const mutualFundDetails = z
  .object({
    target_goal: requiredDetailAmount('Target goal'),
    // Capped at the family horizon's own limit (families_goal_horizon_positive).
    goal_horizon_years: optionalYears('Goal horizon', 1, 40),
    folio_number: optionalDetailText(MAX_LENGTH.code),
    // Absent on rows saved before the choice existed; those are SIPs.
    investment_type: z.enum(['sip', 'lumpsum'], { error: 'Choose a type.' }).optional(),
    // The day principal_amount was right. SIP instalments since then are added
    // when it is read (investedToDate), never written back by a job.
    invested_as_of: isoDate.optional(),
  })
  .strict()

export const fixedIncomeDetails = z
  .object({
    asset_type: requiredText('Asset type', MAX_LENGTH.short),
    // Only what the advisor typed, e.g. off the certificate. Absent means the
    // figure is calculated from the terms (see amountDueFor, decision D4).
    maturity_amount: optionalDetailAmount(),
    maturity_date: isoDate.optional(),
    // No deposit or bond pays half its principal a year; 50% catches "750"
    // typed for 7.50 without rejecting anything real.
    interest_rate: z
      .number({ error: 'Enter the rate as a number.' })
      .min(0, 'Interest rate cannot be negative.')
      .max(50, 'Interest rate must be 50% or less.')
      .optional(),
    start_date: isoDate.optional(),
    payout_type: z.enum(['cumulative', 'payout'], { error: 'Choose a payout type.' }).optional(),
    payout_frequency: z
      .enum(['monthly', 'quarterly', 'half_yearly', 'annual'], { error: 'Choose a frequency.' })
      .optional(),
    remarks: optionalDetailText(MAX_LENGTH.note),
  })
  .strict()

/**
 * A beneficiary owner ID: 16 digits at CDSL, or IN and 14 digits at NSDL.
 * Statements print it in groups, so spaces are dropped.
 */
export const dematDetails = z
  .object({
    bo_id: z
      .string()
      .transform((value) => value.replace(/\s/g, '').toUpperCase() || undefined)
      .refine((value) => value === undefined || /^(\d{16}|IN\d{14})$/.test(value), {
        message: 'Enter 16 digits, or IN followed by 14 digits.',
      })
      .optional(),
  })
  .strict()

export const holdingDetailSchemas = {
  life_insurance: lifeInsuranceDetails,
  general_insurance: generalInsuranceDetails,
  mutual_fund: mutualFundDetails,
  fixed_income: fixedIncomeDetails,
  demat: dematDetails,
} as const

export type HoldingCategory = keyof typeof holdingDetailSchemas
export type HoldingDetails = {
  [K in HoldingCategory]: z.infer<(typeof holdingDetailSchemas)[K]>
}

// Null is included explicitly in the input union for uniformity and visibility
// at the input boundary: an empty holding draft supplies null for principalAmount,
// periodicAmount, and nextDueDate, so the schemas must accept null as input.
const optionalIsoDate = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) return null
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  })
  .superRefine((value, ctx) => {
    if (value !== null) isoDateRules(value, ctx)
  })

const optionalAmount = z
  .union([z.number(), z.string(), z.null()])
  .transform((value) => {
    if (value === null) return null
    if (typeof value === 'number') return value
    const trimmed = value.trim()
    return trimmed === '' ? null : Number(trimmed)
  })
  .superRefine((value, ctx) => {
    if (value !== null) amountRules(value, ctx)
  })

/** A family never has more people than this on one policy. */
export const MAX_COVERED = 25

const coveredMember = z.object({
  memberId: z.string().uuid('Choose a member from the list.'),
  amount: optionalAmount,
})

const holdingBase = {
  memberId: z.string().uuid('Choose a member from the list.').nullable(),
  managedBy: z.enum(['self', 'external'], { error: 'Choose who manages this.' }),
  label: requiredText('A name for this record', MAX_LENGTH.label),
  institution: optionalText(MAX_LENGTH.name),
  principalAmount: optionalAmount,
  periodicAmount: optionalAmount,
  nextDueDate: optionalIsoDate,
  dueFrequency: z.enum(['annual', 'half_yearly', 'quarterly', 'monthly', 'one_time']),
  remindersEnabled: z.boolean(),
  /**
   * The due date the edit form was opened with. It is how an update tells
   * "the advisor changed the date" from "the date moved underneath an open
   * form" (a renewal in the meantime) — see updateHolding. Absent on a create.
   */
  openedDueDate: optionalIsoDate.optional(),
  /**
   * The people a health policy covers, each with their own cover amount.
   * Accepted on every category so one actions module serves all four; limiting
   * it to health is the saving action's job, where the category is known.
   */
  coveredMembers: z
    .array(coveredMember)
    .max(MAX_COVERED, `List at most ${MAX_COVERED} covered members.`)
    .superRefine((list, ctx) => {
      const seen = new Set<string>()
      for (const [index, entry] of list.entries()) {
        // Postgres uuid ignores hex case, so the check must too.
        const key = entry.memberId.toLowerCase()
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            message: 'The same member is listed more than once.',
            path: [index, 'memberId'],
          })
        }
        seen.add(key)
      }
    })
    .optional(),
}

/**
 * The whole row, not just the JSONB. Discriminating on category is what lets a
 * single actions module serve all four sections while still enforcing each
 * category's own required detail fields.
 */
export const holdingInput = z.discriminatedUnion('category', [
  z.object({ ...holdingBase, category: z.literal('life_insurance'), details: lifeInsuranceDetails }),
  z.object({ ...holdingBase, category: z.literal('general_insurance'), details: generalInsuranceDetails }),
  z.object({ ...holdingBase, category: z.literal('mutual_fund'), details: mutualFundDetails }),
  z
    .object({ ...holdingBase, category: z.literal('fixed_income'), details: fixedIncomeDetails })
    // ISO dates sort as text. Out here because maturity is a column, not a detail.
    .refine(
      ({ details, nextDueDate }) =>
        !details.start_date || !nextDueDate || details.start_date < nextDueDate,
      {
        message: 'Start date must be before the maturity date.',
        path: ['details', 'start_date'],
      },
    ),
  // An account, not a sum of money: it always belongs to one person, and it
  // has no amount, date or reminder to keep out of the renewals machinery.
  z.object({
    ...holdingBase,
    category: z.literal('demat'),
    label: requiredText('Company name', MAX_LENGTH.label),
    memberId: z
      .string({ error: 'Choose who holds this account.' })
      .uuid('Choose a member from the list.'),
    principalAmount: z.null(),
    periodicAmount: z.null(),
    nextDueDate: z.null(),
    dueFrequency: z.literal('one_time'),
    remindersEnabled: z.literal(false),
    details: dematDetails,
  }),
])

export type HoldingInput = z.infer<typeof holdingInput>

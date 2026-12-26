import type { CoveredMember } from '@/lib/queries/covered-members'
import type { DueFrequency, Holding, ManagedBy } from '@/lib/queries/families'

/**
 * One draft shape for all four categories. The differences live entirely in
 * `details`, which each section reads and writes through the helpers below —
 * so the four sections stay thin while the plumbing exists once.
 */
export interface HoldingDraft {
  memberId: string | null
  managedBy: ManagedBy
  label: string
  institution: string
  principalAmount: number | null
  periodicAmount: number | null
  nextDueDate: string | null
  dueFrequency: DueFrequency
  remindersEnabled: boolean
  details: Record<string, unknown>
  /** The due date when the editor opened; null for a new record. */
  openedDueDate: string | null
  /**
   * The people this policy covers, each with their own sum insured. Only the
   * general-insurance editor offers a control for it; the other three carry
   * the empty list they start with, which the saving action ignores.
   */
  coveredMembers: CoveredMember[]
}

export function emptyHoldingDraft(): HoldingDraft {
  return {
    memberId: null,
    managedBy: 'self',
    label: '',
    institution: '',
    principalAmount: null,
    periodicAmount: null,
    nextDueDate: null,
    dueFrequency: 'annual',
    remindersEnabled: true,
    details: {},
    openedDueDate: null,
    coveredMembers: [],
  }
}

export function toHoldingDraft(holding: Holding): HoldingDraft {
  return {
    memberId: holding.memberId,
    managedBy: holding.managedBy,
    label: holding.label,
    institution: holding.institution ?? '',
    principalAmount: holding.principalAmount,
    periodicAmount: holding.periodicAmount,
    nextDueDate: holding.nextDueDate,
    dueFrequency: holding.dueFrequency,
    remindersEnabled: holding.remindersEnabled,
    details: (holding.details as Record<string, unknown>) ?? {},
    openedDueDate: holding.nextDueDate,
    // Copied, not shared: the editor edits the draft, and a rejected save
    // leaves the row on screen as it was read.
    coveredMembers: holding.coveredMembers.map((entry) => ({ ...entry })),
  }
}

export function detail(draft: HoldingDraft, key: string): string {
  const value = draft.details[key]
  return value === undefined || value === null ? '' : String(value)
}

/** Empty means absent: a blank string would fail the strict optional schemas. */
export function setDetail(
  draft: HoldingDraft,
  key: string,
  value: string | number | undefined,
): Partial<HoldingDraft> {
  const next = { ...draft.details }
  if (value === undefined || value === '') delete next[key]
  else next[key] = value
  return { details: next }
}

/**
 * `fromZodError` keys nested issues by their full dotted path, so a detail
 * field's error lives under `details.<key>`. This is the one place that
 * prefix convention is spelled out, the same way `${id}-error` lives only in
 * FieldError.tsx.
 */
export function detailError(errors: Record<string, string>, key: string): string | undefined {
  return errors[`details.${key}`]
}

/**
 * The covered list's error, wherever on the list it landed.
 *
 * `fromZodError` keys by the full dotted path, so the rules on the list as a
 * whole arrive under `coveredMembers` (the 25-person cap) while a per-person
 * rule arrives under `coveredMembers.<index>.<field>` — the duplicate check
 * reports exactly `coveredMembers.1.memberId`. The list is one control and
 * shows one message for all of them, because the alternative is a message
 * per row, which has nowhere to render on the cover types that show no rows.
 */
export function coveredMembersError(errors: Record<string, string>): string | undefined {
  const key = Object.keys(errors).find(
    (candidate) => candidate === 'coveredMembers' || candidate.startsWith('coveredMembers.'),
  )
  return key === undefined ? undefined : errors[key]
}

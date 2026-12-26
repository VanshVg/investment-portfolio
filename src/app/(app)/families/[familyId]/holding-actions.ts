'use server'

import { revalidatePath } from 'next/cache'
import { createServerSupabase } from '@/lib/supabase/server'
import { holdingInput, type HoldingInput } from '@/lib/validation/holdings'
import { applyDueDateEdit } from '@/lib/domain/due-dates'
import { scheduleForFrequency } from '@/lib/domain/due-schedule'
import { fromPostgrestError, fromZodError, fromEmptyWrite, type ActionResult } from '@/lib/actions/result'
import { householdIsLive } from './household'
import { reconcileDueInstances } from '@/lib/reminders/reconcile'
import { horizonFrom } from '@/lib/reminders/horizon'
import { todayInIndia } from '@/lib/domain/dates'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/db/types.generated'

/**
 * Regenerates a holding's due instances after a successful write.
 *
 * Deliberately cannot fail the action. The holding is the advisor's actual
 * data and it is already saved; reporting failure here would claim a write did
 * not happen when it did. Stale instances are self-correcting — the daily job
 * runs the same reconciliation for every holding.
 */
async function refreshSchedule(
  supabase: SupabaseClient<Database>,
  holdingId: string,
): Promise<void> {
  try {
    await reconcileDueInstances(supabase, holdingId, horizonFrom(todayInIndia()))
  } catch (cause) {
    console.error(`due-instance refresh failed for holding ${holdingId}`, cause)
  }
}

const MEMBER_NOT_IN_FAMILY_ERROR: ActionResult = {
  ok: false,
  fieldErrors: { memberId: 'That family member does not belong to this household.' },
}

const DUE_DATE_MOVED_ERROR: ActionResult = {
  ok: false,
  formError:
    'The due date on this record changed while you were editing it. It may have been marked renewed. Refresh the page and enter the date again.',
}

const MEMBER_REMOVED_ERROR: ActionResult = {
  ok: false,
  fieldErrors: { memberId: 'That family member has been removed. Choose someone else.' },
}

/**
 * `member_id` only has a foreign key to `family_members`, which checks that
 * the row exists, not that it belongs to this household — so without this
 * check a member id borrowed from a different family would be accepted.
 *
 * A removed member (decision D2) cannot be newly given a holding. A holding
 * already attributed to them keeps that attribution through an edit
 * (`currentMemberId`), so saving some other field does not force the advisor
 * to reassign it.
 */
async function memberBelongsToFamily(
  supabase: SupabaseClient<Database>,
  memberId: string,
  familyId: string,
  currentMemberId: string | null = null,
): Promise<ActionResult | null> {
  const { data, error } = await supabase
    .from('family_members')
    .select('id, deleted_at')
    .eq('id', memberId)
    .eq('family_id', familyId)
    .maybeSingle()
  if (error) return fromPostgrestError(error)
  if (!data) return MEMBER_NOT_IN_FAMILY_ERROR
  if (data.deleted_at !== null && memberId !== currentMemberId) return MEMBER_REMOVED_ERROR
  return null
}

/**
 * Every covered person must belong to this household and must not be newly
 * removed. A removed person already on this policy keeps their row through an
 * edit, so the existing set is read only when a removed person turns up.
 *
 * `memberBelongsToFamily` reports on the policyholder field, which is the
 * wrong place for a covered-list failure, so these are form errors that name
 * the person.
 */
async function checkCoveredMembers(
  supabase: SupabaseClient<Database>,
  list: { memberId: string }[],
  familyId: string,
  currentMemberId: string | null,
  holdingId: string | null,
): Promise<ActionResult | null> {
  const { data: found, error } = await supabase
    .from('family_members')
    .select('id, name, deleted_at')
    .in('id', [...new Set(list.map((entry) => entry.memberId))])
    .eq('family_id', familyId)
  if (error) return fromPostgrestError(error)

  const byId = new Map((found ?? []).map((row) => [row.id.toLowerCase(), row]))
  if (list.some((entry) => !byId.has(entry.memberId.toLowerCase()))) {
    return {
      ok: false,
      formError: 'Someone in the covered list does not belong to this household. Remove them and save again.',
    }
  }

  const removed = (found ?? []).filter((row) => row.deleted_at !== null)
  if (removed.length === 0) return null

  const alreadyCovered = new Set<string>()
  if (holdingId !== null) {
    const { data: existing, error: existingError } = await supabase
      .from('holding_covered_members')
      .select('member_id')
      .eq('holding_id', holdingId)
    if (existingError) return fromPostgrestError(existingError)
    for (const row of existing ?? []) alreadyCovered.add(row.member_id.toLowerCase())
  }
  const exempt = currentMemberId?.toLowerCase() ?? null
  const newlyRemoved = removed.find(
    (row) => !alreadyCovered.has(row.id.toLowerCase()) && row.id.toLowerCase() !== exempt,
  )
  if (newlyRemoved) {
    return {
      ok: false,
      formError: `${newlyRemoved.name} has been removed from the family and cannot be added as covered. Remove them from the covered list.`,
    }
  }
  return null
}

type CoveredRow = { member_id: string; amount: number | null }

/**
 * Checks the covered list of a save and turns it into the rows the replace
 * function reads. Runs before the holding write so a rejection writes nothing.
 *
 * Returns `rows: undefined` when the covered set must not be touched at all:
 * the input carries no `coveredMembers` (the database function refuses a null,
 * and a caller that never mentions the list cannot mean to empty it), or the
 * category is one that can never have had a set. An explicit empty list on a
 * general-insurance row is different -- it means "clear the set", and is
 * passed on as `[]`.
 */
async function prepareCoveredRows(
  supabase: SupabaseClient<Database>,
  value: HoldingInput,
  familyId: string,
  currentMemberId: string | null,
  holdingId: string | null,
): Promise<{ rows: CoveredRow[] | undefined } | ActionResult> {
  const list = value.coveredMembers
  if (list === undefined) return { rows: undefined }

  const isHealth =
    value.category === 'general_insurance' && value.details.sub_category === 'health'
  if (!isHealth) {
    if (list.length > 0) {
      return {
        ok: false,
        formError:
          'Only a health policy can cover several people. Remove the covered members and save again.',
      }
    }
    // A general-insurance row may have been health until this save, and the
    // form stops offering the covered control the moment it is not — so the
    // empty list has to be written, or the rows it no longer admits to
    // covering stay behind with no way to remove them. The other three
    // categories can never have had a set (the covered control is
    // general-insurance only, and updateHolding refuses a category change),
    // so they skip the call rather than paying a round trip to delete nothing.
    return { rows: value.category === 'general_insurance' ? [] : undefined }
  }

  // An empty list has nothing to check; one query answers the whole list.
  if (list.length > 0) {
    const listError = await checkCoveredMembers(supabase, list, familyId, currentMemberId, holdingId)
    if (listError) return listError
  }

  // Absent means individual: rows saved before cover types existed carry none.
  const coverType = value.details.cover_type ?? 'individual'
  const ids = list.map((entry) => entry.memberId.toLowerCase())

  if (coverType === 'individual') {
    // Without a policyholder yet, one listed person is fine; a second is not.
    const holder = value.memberId?.toLowerCase() ?? null
    const others = holder === null ? ids.length > 1 : ids.some((id) => id !== holder)
    if (others) {
      return {
        ok: false,
        formError:
          'This policy is set to cover one person, but other people are still listed. Remove them first, or choose a different cover type.',
      }
    }
  } else if (
    // An empty list means "not filled in yet", so it cannot omit anyone.
    list.length > 0 &&
    value.memberId !== null &&
    !ids.includes(value.memberId.toLowerCase())
  ) {
    return {
      ok: false,
      formError: 'The policyholder must be one of the covered members for this cover type.',
    }
  }

  return {
    rows: list.map((entry) => ({
      member_id: entry.memberId,
      // A floater has one shared sum; a per-person figure would be data the
      // policy does not have.
      amount: coverType === 'floater' ? null : entry.amount,
    })),
  }
}

/** Replaces a holding's covered set in one atomic call. Null when nothing failed. */
async function writeCoveredRows(
  supabase: SupabaseClient<Database>,
  holdingId: string,
  rows: CoveredRow[] | undefined,
): Promise<ActionResult | null> {
  if (rows === undefined) return null
  const { error } = await supabase.rpc('replace_holding_covered_members', {
    p_holding_id: holdingId,
    p_rows: rows,
  })
  return error ? fromPostgrestError(error) : null
}

export async function createHolding(familyId: string, input: unknown): Promise<ActionResult> {
  const parsed = holdingInput.safeParse(input)
  if (!parsed.success) return fromZodError(parsed.error)
  const value = parsed.data

  const supabase = await createServerSupabase()

  const deletedHousehold = await householdIsLive(supabase, familyId)
  if (deletedHousehold) return deletedHousehold

  if (value.memberId !== null) {
    const membershipError = await memberBelongsToFamily(supabase, value.memberId, familyId)
    if (membershipError) return membershipError
  }

  const covered = await prepareCoveredRows(supabase, value, familyId, null, null)
  if ('ok' in covered) return covered

  const { data, error } = await supabase
    .from('holdings')
    .insert({
      family_id: familyId,
      member_id: value.memberId,
      category: value.category,
      managed_by: value.managedBy,
      label: value.label,
      institution: value.institution,
      principal_amount: value.principalAmount,
      periodic_amount: value.periodicAmount,
      // A new record's first due date is by definition its anchor.
      anchor_due_date: value.nextDueDate,
      next_due_date: value.nextDueDate,
      due_frequency: value.dueFrequency,
      reminders_enabled: value.remindersEnabled,
      details: value.details,
    })
    .select('id')
    .single()

  if (error) return fromPostgrestError(error)

  // Before the covered-set result, for the same reason as in updateHolding:
  // the holding is saved either way, so its schedule is built either way.
  await refreshSchedule(supabase, data!.id)

  const coveredError = await writeCoveredRows(supabase, data!.id, covered.rows)
  if (coveredError) return coveredError

  revalidatePath(`/families/${familyId}`)
  return { ok: true, id: data!.id }
}

export async function updateHolding(
  id: string,
  familyId: string,
  input: unknown,
): Promise<ActionResult> {
  const parsed = holdingInput.safeParse(input)
  if (!parsed.success) return fromZodError(parsed.error)
  const value = parsed.data

  const supabase = await createServerSupabase()

  // The current schedule is needed to decide whether this is a real date edit,
  // and the current category is needed below to guard against `details` meant
  // for a different category ending up on this row (category itself is never
  // written by this action, so the column can never actually change).
  const { data: current, error: readError } = await supabase
    .from('holdings')
    .select('anchor_due_date, next_due_date, due_frequency, category, member_id')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (readError) return fromPostgrestError(readError)
  // Deleted in another tab since the form opened: say so rather than
  // writing to a row the advisor can no longer see.
  if (!current) return fromEmptyWrite()

  if (current.category !== value.category) {
    return {
      ok: false,
      formError: 'The category on this record cannot be changed here. Refresh the page and try again.',
    }
  }

  if (value.memberId !== null) {
    const membershipError = await memberBelongsToFamily(
      supabase,
      value.memberId,
      familyId,
      current.member_id,
    )
    if (membershipError) return membershipError
  }

  const covered = await prepareCoveredRows(supabase, value, familyId, current.member_id, id)
  if ('ok' in covered) return covered

  // Whether the advisor changed the date is judged against the date their
  // form opened with, not the one in the database now. The two differ when
  // the record was marked renewed while the form was open (T9): judged
  // against the database, the form's stale date looked like a correction and
  // re-anchored the schedule backwards, silently undoing the renewal.
  // Callers that do not say what they opened with fall back to the old rule.
  const openedDueDate =
    value.openedDueDate === undefined ? current.next_due_date : value.openedDueDate
  const dateEdited = value.nextDueDate !== openedDueDate

  // A real correction on top of a move the advisor never saw is refused
  // rather than guessed at: either reading of it could be wrong.
  if (dateEdited && current.next_due_date !== openedDueDate) return DUE_DATE_MOVED_ERROR

  // Left untouched, the schedule columns are not written at all, so a renewal
  // that lands between the read above and this write is not overwritten.
  // A changed frequency is the exception: it can leave the current date off
  // the schedule, so the anchor may have to move with it.
  const stored = { anchorDueDate: current.anchor_due_date, nextDueDate: current.next_due_date }
  const schedule = dateEdited
    ? applyDueDateEdit(stored, value.nextDueDate)
    : value.dueFrequency !== current.due_frequency
      ? scheduleForFrequency(stored, value.dueFrequency)
      : null

  // The category pre-read above already proves this row is readable under RLS,
  // but a SELECT policy passing says nothing about the UPDATE policy: they are
  // separate grants in Postgres and can diverge. `.select('id')` makes that
  // check explicit here instead of relying on the pre-read as an accident.
  let update = supabase
    .from('holdings')
    .update({
      member_id: value.memberId,
      managed_by: value.managedBy,
      label: value.label,
      institution: value.institution,
      principal_amount: value.principalAmount,
      periodic_amount: value.periodicAmount,
      ...(schedule && {
        anchor_due_date: schedule.anchorDueDate,
        next_due_date: schedule.nextDueDate,
      }),
      due_frequency: value.dueFrequency,
      reminders_enabled: value.remindersEnabled,
      details: value.details,
    })
    .eq('id', id)
    .is('deleted_at', null)
  // A date correction applies only while the date is still the one read
  // above, so a renewal racing this save cannot be overwritten either.
  if (schedule) {
    update =
      current.next_due_date === null
        ? update.is('next_due_date', null)
        : update.eq('next_due_date', current.next_due_date)
  }
  const { data: updated, error } = await update.select('id')

  if (error) return fromPostgrestError(error)
  if (!updated || updated.length === 0) {
    return schedule ? DUE_DATE_MOVED_ERROR : fromEmptyWrite()
  }

  // Before the covered-set result is acted on: the holding itself is written,
  // so its schedule is already out of date whether or not the covered rows
  // went in. Returning first left the due instances stale until the next
  // daily reconcile.
  await refreshSchedule(supabase, id)

  const coveredError = await writeCoveredRows(supabase, id, covered.rows)
  if (coveredError) return coveredError

  revalidatePath(`/families/${familyId}`)
  return { ok: true, id }
}

export async function deleteHolding(id: string, familyId: string): Promise<ActionResult> {
  const supabase = await createServerSupabase()
  // A soft delete (decision D2): hidden from every listing and from the
  // reminder sweep, restorable by hand in the database (see
  // docs/deployment.md). Its due instances and
  // reminder log are kept, so a restore brings its schedule back with it.
  // RLS applies its USING clause to UPDATE as a row filter, not an error, so
  // `.select('id')` is required to tell "deleted" from "RLS silently kept
  // the row" — an empty error-free result is the latter.
  const { data: deleted, error } = await supabase
    .from('holdings')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null)
    .select('id')
  if (error) return fromPostgrestError(error)
  if (!deleted || deleted.length === 0) return fromEmptyWrite()

  revalidatePath(`/families/${familyId}`)
  revalidatePath('/renewals')
  return { ok: true, id }
}

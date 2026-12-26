'use client'

import { FieldError } from '@/components/ledger/FieldError'
import { memberName } from '@/components/ledger/MemberSelect'
import { MoneyInput } from '@/components/ledger/MoneyInput'
import { FIELD_LABEL } from '@/components/ui/styles'
import type { CoveredMember } from '@/lib/queries/covered-members'
import type { Member } from '@/lib/queries/families'
import { todayInIndia } from '@/lib/domain/dates'
import { formatINR } from '@/lib/domain/money'
import { coveredMembersError } from './holding-draft'
import { ageLabel, relationLabel } from './member-labels'

/**
 * The sum of what each person is insured for, shown under the list as it is
 * typed and in the Coverage column once saved. Null when no one has an amount, so the
 * column can say so: formatINR renders a missing amount as ₹0, which would
 * claim the policy insures nobody for anything.
 */
export function totalCovered(covered: CoveredMember[]): number | null {
  const amounts = covered.map((entry) => entry.amount).filter((amount): amount is number => amount !== null)
  return amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0)
}

function countLabel(count: number): string {
  if (count === 0) return 'Nobody selected yet'
  return count === 1 ? '1 person covered' : `${count} people covered`
}

/**
 * Who a health policy covers, and for how much each.
 *
 * One control serves all three cover types. `individual` has nothing to
 * choose — the policyholder field already says who is covered, so the list
 * does not appear at all. `multi_individual` is the case this exists for: one
 * policy, several people, a sum insured each. A floater has a single shared
 * sum, which is the holding's own Coverage figure, so the people are listed
 * but no per-person amount is.
 *
 * Switching to floater therefore hides the amounts without clearing them, so
 * switching back restores what was typed. Dropping them is the saving
 * action's job (a floater's rows are stored with a null amount); doing it
 * here as well would cost an advisor their figures to a mis-click on a
 * select.
 */
export function CoveredMembers({
  id,
  members,
  coverType,
  value,
  onChange,
  errors,
}: {
  id: string
  members: Member[]
  coverType: string
  value: CoveredMember[]
  onChange: (next: CoveredMember[]) => void
  errors: Record<string, string>
}) {
  const error = coveredMembersError(errors)
  const hidden = coverType === 'individual'
  // The list is hidden for individual cover but its error slot is not: the
  // draft keeps the amounts across the switch, so a stale per-person figure
  // can still be rejected afterwards — and a rejection with nowhere to render
  // is one the advisor never sees at all.
  if (hidden && error === undefined) return null

  const ownSums = coverType === 'multi_individual'
  const total = totalCovered(value)
  const today = todayInIndia()
  const covered = new Map(value.map((entry) => [entry.memberId, entry]))
  // The same rule MemberSelect applies to the policyholder: someone who has
  // left the family but is already covered stays on the policy and stays
  // tickable, so a save cannot quietly drop them; someone who has left and is
  // not covered cannot be added now.
  const offerable = members.filter((member) => !member.removed || covered.has(member.id))

  function toggle(memberId: string, checked: boolean) {
    if (!checked) {
      onChange(value.filter((entry) => entry.memberId !== memberId))
      return
    }
    // Appended rather than sorted into the members' order, so the list an
    // existing policy was read in — the insurer's own schedule order — is the
    // order it is saved back in.
    onChange([...value, { memberId, amount: null }])
  }

  function setAmount(memberId: string, amount: number | null) {
    onChange(value.map((entry) => (entry.memberId === memberId ? { ...entry, amount } : entry)))
  }

  return (
    <div className="md:col-span-4">
      {!hidden && (
        <fieldset aria-describedby={error ? `${id}-error` : undefined}>
          <legend className={FIELD_LABEL}>Covered members</legend>
          <div className="mt-1 max-w-xl overflow-hidden rounded-md border border-line-strong bg-white">
            {ownSums && (
              <div
                aria-hidden
                className={`flex justify-between border-b border-line bg-paper/60 px-3 py-2 ${FIELD_LABEL}`}
              >
                <span>Name</span>
                <span className="w-32 sm:w-40">Sum insured</span>
              </div>
            )}
            <ul>
              {offerable.map((member) => {
                const entry = covered.get(member.id)
                const name = memberName(members, member.id)
                const boxId = `${id}-${member.id}`
                return (
                  // One height ticked or not, so the rows below never jump.
                  <li
                    key={member.id}
                    className="flex min-h-[52px] items-center gap-3 border-b border-line px-3 py-1.5 last:border-0"
                  >
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={boxId}
                        className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-ink"
                      >
                        <input
                          id={boxId}
                          type="checkbox"
                          checked={entry !== undefined}
                          onChange={(event) => toggle(member.id, event.target.checked)}
                          aria-describedby={`${boxId}-about`}
                          className="h-4 w-4 shrink-0"
                        />
                        {name}
                      </label>
                      <p id={`${boxId}-about`} className="pl-[26px] text-[12px] text-ink-soft">
                        {relationLabel(member.relation)}
                        {member.dateOfBirth && ` · ${ageLabel(member.dateOfBirth, today)}`}
                      </p>
                    </div>
                    {entry !== undefined && ownSums && (
                      <MoneyInput
                        id={`${boxId}-amount`}
                        label={`Sum insured for ${name}`}
                        labelHidden
                        value={entry.amount}
                        onChange={(amount) => setAmount(member.id, amount)}
                        className="w-32 shrink-0 sm:w-40"
                      />
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-line bg-paper/60 px-3 py-2 text-[12.5px] text-ink-soft">
              <span>{countLabel(value.length)}</span>
              {ownSums && total !== null && (
                <span>
                  Total <span className="font-mono font-medium text-ink">{formatINR(total)}</span>
                </span>
              )}
            </div>
          </div>
        </fieldset>
      )}
      <FieldError id={id} message={error} />
    </div>
  )
}

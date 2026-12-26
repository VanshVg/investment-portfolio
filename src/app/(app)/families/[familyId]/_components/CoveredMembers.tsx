'use client'

import { FieldError } from '@/components/ledger/FieldError'
import { memberName } from '@/components/ledger/MemberSelect'
import { MoneyInput } from '@/components/ledger/MoneyInput'
import { FIELD_LABEL } from '@/components/ui/styles'
import type { CoveredMember } from '@/lib/queries/covered-members'
import type { Member } from '@/lib/queries/families'
import { coveredMembersError } from './holding-draft'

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
          <ul className="mt-1 flex flex-wrap items-end gap-x-6 gap-y-1">
            {offerable.map((member) => {
              const entry = covered.get(member.id)
              const name = memberName(members, member.id)
              const boxId = `${id}-${member.id}`
              return (
                <li key={member.id} className="flex items-end gap-2.5">
                  <label htmlFor={boxId} className="flex h-9 items-center gap-2 text-[13px] text-ink">
                    <input
                      id={boxId}
                      type="checkbox"
                      checked={entry !== undefined}
                      onChange={(event) => toggle(member.id, event.target.checked)}
                      className="h-4 w-4"
                    />
                    {name}
                  </label>
                  {entry !== undefined && coverType === 'multi_individual' && (
                    <MoneyInput
                      id={`${boxId}-amount`}
                      label={`Sum insured for ${name}`}
                      value={entry.amount}
                      onChange={(amount) => setAmount(member.id, amount)}
                      className="w-36"
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}
      <FieldError id={id} message={error} />
    </div>
  )
}

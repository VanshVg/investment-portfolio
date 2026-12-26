import { Amount, Missing } from '@/components/ledger/Missing'
import { memberName } from '@/components/ledger/MemberSelect'
import { todayInIndia } from '@/lib/domain/dates'
import type { Holding, Member } from '@/lib/queries/families'
import { ageLabel, relationLabel } from './member-labels'

const HEAD = 'px-3 py-1.5 font-medium'
const BODY = 'px-3 py-1.5'

/**
 * Who a saved health policy covers and for how much, laid out like the insured
 * persons' schedule on the policy itself. A floater has one sum for everyone,
 * so it is a single cell alongside all of them.
 */
export function CoveredTable({
  policy,
  members,
  floater,
}: {
  policy: Holding
  members: Member[]
  floater: boolean
}) {
  const today = todayInIndia()

  return (
    <table
      aria-label={`People covered by ${policy.label}`}
      className="w-full max-w-xl border-collapse border border-line bg-white text-[12px]"
    >
      <thead>
        <tr className="border-b border-line bg-paper/60 text-left text-[10.5px] uppercase tracking-[0.04em] text-ink-soft">
          <th className={HEAD}>Name</th>
          <th className={HEAD}>Relation</th>
          <th className={HEAD}>Age</th>
          <th className={`${HEAD} text-right`}>Sum insured</th>
        </tr>
      </thead>
      <tbody>
        {policy.coveredMembers.map((entry, index) => {
          const member = members.find((candidate) => candidate.id === entry.memberId)
          return (
            <tr key={entry.memberId} className="border-b border-line last:border-0">
              {/* Removed people stay named: they are on the insurer's
                  schedule whether or not they are still in the family. */}
              <td className={BODY}>{memberName(members, entry.memberId)}</td>
              <td className={BODY}>{member ? relationLabel(member.relation) : <Missing />}</td>
              <td className={`whitespace-nowrap ${BODY}`}>
                {member?.dateOfBirth ? ageLabel(member.dateOfBirth, today) : <Missing />}
              </td>
              {!floater && (
                <td className={`whitespace-nowrap ${BODY} text-right font-mono`}>
                  <Amount value={entry.amount} />
                </td>
              )}
              {floater && index === 0 && (
                <td
                  rowSpan={policy.coveredMembers.length}
                  className={`whitespace-nowrap border-l border-line ${BODY} text-right font-mono`}
                >
                  <Amount value={policy.principalAmount} />
                  <span className="block font-sans text-[11px] text-ink-soft"> shared</span>
                </td>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

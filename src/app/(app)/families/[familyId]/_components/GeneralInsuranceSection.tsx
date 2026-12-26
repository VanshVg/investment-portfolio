'use client'

import { EditableSection, SNUG } from '@/components/ledger/EditableSection'
import { Field, TextField } from '@/components/ledger/Field'
import { fieldErrorProps } from '@/components/ledger/FieldError'
import { ManagedByPill } from '@/components/ledger/ManagedByPill'
import { Amount, Missing } from '@/components/ledger/Missing'
import { MemberSelect, memberName } from '@/components/ledger/MemberSelect'
import { MoneyInput } from '@/components/ledger/MoneyInput'
import { DateField } from '@/components/ledger/DateField'
import { inputClass } from '@/components/ui/styles'
import { formatDMY } from '@/lib/domain/dates'
import type { Holding, Member } from '@/lib/queries/families'
import type { ActionResult } from '@/lib/actions/result'
import {
  detail,
  detailError,
  emptyHoldingDraft,
  setDetail,
  toHoldingDraft,
  type HoldingDraft,
} from './holding-draft'
import {
  CELL,
  ManagedBySelect,
  PremiumFrequencyNote,
  PremiumFrequencySelect,
  RemindersToggle,
} from './holding-fields'
import { CoveredMembers } from './CoveredMembers'
import { CoveredTable } from './CoveredTable'

/** How many people a health policy covers, and whether each has their own sum. */
const COVER_TYPES: { value: string; label: string }[] = [
  { value: 'individual', label: 'One person' },
  { value: 'multi_individual', label: 'Several people, own sums' },
  { value: 'floater', label: 'Floater, one shared sum' },
]

/**
 * Absent means individual, here as on the server: no existing health row
 * carries the key and a new row adds none, so an unanswered question reads
 * the same whether it was never asked or answered "one person".
 */
function coverTypeOf(draft: HoldingDraft): string {
  return detail(draft, 'cover_type') || 'individual'
}

/**
 * What the Coverage column shows for several people on their own sums: the
 * sum of what each is insured for. Null when no one has an amount, so the
 * column can say so: formatINR renders a missing amount as ₹0, which would
 * claim the policy insures nobody for anything.
 */
function totalCovered(covered: Holding['coveredMembers']): number | null {
  const amounts = covered.map((entry) => entry.amount).filter((amount): amount is number => amount !== null)
  return amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0)
}

/** Only health cover is written on several people at once. */
function isHealth(draft: HoldingDraft): boolean {
  return detail(draft, 'sub_category') === 'health'
}

/**
 * Whether the per-person sums replace the policy's single coverage figure.
 * Tied to the sub-category as well as the cover type, because a draft switched
 * away from health keeps the cover type it had — hidden, not cleared.
 */
function hasPerPersonSums(draft: HoldingDraft): boolean {
  return isHealth(draft) && coverTypeOf(draft) === 'multi_individual'
}

/**
 * The row as it is saved. A health policy insures people, so it goes out with
 * no insured asset, including one left by an older row. A vehicle policy insures one vehicle, so it goes out
 * with nobody covered and no cover type — a list or a cover type left behind
 * by a category change is a fact about the row that is not true, and the
 * server rightly refuses it.
 *
 * Dropped on the way out rather than cleared in the draft, so switching back
 * to health inside the same open form restores exactly what was typed. It is
 * the same split as the per-person amounts across a switch to floater: the
 * draft keeps the people, the payload drops them.
 */
function toSaved(draft: HoldingDraft) {
  const input = { ...draft, category: 'general_insurance' as const }
  const details = { ...draft.details }
  if (isHealth(draft)) {
    delete details.insured_asset
    return { ...input, details }
  }
  delete details.cover_type
  return { ...input, details, coveredMembers: [] }
}

/** Stored lowercase; shown the way a person would write them. */
const SUB_CATEGORIES: { value: string; label: string }[] = [
  { value: 'health', label: 'Health' },
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'other', label: 'Other' },
]

function subCategoryLabel(value: unknown): string {
  return SUB_CATEGORIES.find((option) => option.value === value)?.label ?? 'No category'
}

export function GeneralInsuranceSection({
  familyId,
  members,
  holdings,
  createHolding,
  updateHolding,
  deleteHolding,
}: {
  familyId: string
  members: Member[]
  holdings: Holding[]
  createHolding: (familyId: string, input: unknown) => Promise<ActionResult>
  updateHolding: (id: string, familyId: string, input: unknown) => Promise<ActionResult>
  deleteHolding: (id: string, familyId: string) => Promise<ActionResult>
}) {
  const nameOf = (id: string | null) => memberName(members, id)

  return (
    <EditableSection<Holding, HoldingDraft>
      title="General insurance"
      description="Health and vehicle cover. Health floaters cover the whole household; vehicle policies usually sit with one member."
      columns={[
        // Member leads, as it does in every other section, so the advisor
        // reads "whose, then what" in the same order all the way down.
        { key: 'member', label: 'Member', width: SNUG },
        // This section carries two more facts than the others — category and
        // insured asset — and at the page's width neither fits as a column:
        // a registration number broke across two lines. Both ride on a second
        // line under the policy name instead, which is also where they read
        // best: they qualify the policy rather than standing beside it.
        { key: 'label', label: 'Policy' },
        { key: 'coverage', label: 'Coverage', width: SNUG, align: 'right' },
        { key: 'premium', label: 'Premium', width: SNUG, align: 'right' },
        { key: 'due', label: 'Due date', width: SNUG },
        { key: 'managed', label: 'Managed by', width: SNUG },
      ]}
      rows={holdings}
      rowKey={(row) => row.id}
      rowLabel={(row) => row.label}
      renderRead={(row) => {
        const details = (row.details ?? {}) as Record<string, unknown>
        const draft = toHoldingDraft(row)
        const insuredAsset = isHealth(draft) ? '' : detail(draft, 'insured_asset').trim()
        const coverType = isHealth(draft) ? coverTypeOf(draft) : null
        const multi = coverType === 'multi_individual'
        const total = multi ? totalCovered(row.coveredMembers) : null
        return (
          <>
            <td className={`whitespace-nowrap ${CELL}`}>{nameOf(row.memberId)}</td>
            <td className={CELL}>
              <span className="font-medium">{row.label}</span>
              <span className="mt-0.5 block text-[11.5px] text-ink-soft">
                <span>{subCategoryLabel(details.sub_category)}</span>
                {/* The insured asset is shown only when it says something the
                    policy name does not. On a vehicle policy the two are
                    routinely the same string — the registration number — and
                    printing it twice is noise, not information. */}
                {insuredAsset && insuredAsset !== row.label && <span> · {insuredAsset}</span>}
              </span>
            </td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              <Amount value={multi ? total : row.principalAmount} />
            </td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              <Amount value={row.periodicAmount} />
              <PremiumFrequencyNote value={row.dueFrequency} />
            </td>
            <td className={`whitespace-nowrap ${CELL} font-mono`}>
              {row.nextDueDate ? formatDMY(row.nextDueDate) : <Missing>No date</Missing>}
            </td>
            <td className={`whitespace-nowrap ${CELL}`}>
              <ManagedByPill value={row.managedBy} />
            </td>
          </>
        )
      }}
      // Rows are only ever meaningful where the form offers a control for
      // them: on health, under a cover type that lists people. A row left
      // behind by a category change, or the single row individual cover
      // accepts, would otherwise print names this policy does not stand for
      // — in the individual case, the same name the Member column shows.
      renderBelow={(row) => {
        const draft = toHoldingDraft(row)
        const coverType = coverTypeOf(draft)
        if (!isHealth(draft) || coverType === 'individual' || row.coveredMembers.length === 0) return null
        return <CoveredTable policy={row} members={members} floater={coverType === 'floater'} />
      }}
      renderEdit={(draft, set, errors) => (
        <>
          <Field id="gi-sub" label="Category" error={detailError(errors, 'sub_category')}>
            <select
              id="gi-sub"
              value={detail(draft, 'sub_category') || 'health'}
              onChange={(event) => set(setDetail(draft, 'sub_category', event.target.value))}
              className={inputClass()}
              {...fieldErrorProps('gi-sub', detailError(errors, 'sub_category'))}
            >
              {SUB_CATEGORIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <TextField
            id="gi-label"
            required
            label="Policy name"
            value={draft.label}
            onChange={(label) => set({ label })}
            error={errors.label}
            className="md:col-span-2"
          />
          {/* Several people on their own sums have no single coverage figure:
              the amounts live on the per-person rows and principal_amount is
              not written, so the read view ignores it. Left on screen, the
              habitual Coverage box takes a number that is stored and then
              never shown. Hidden rather than disabled, as the two health
              controls below are — but kept while it carries a rejection,
              which a figure typed before the switch still can. */}
          {(!hasPerPersonSums(draft) || errors.principalAmount) && (
            <MoneyInput
              id="gi-coverage"
              label="Coverage"
              value={draft.principalAmount}
              onChange={(principalAmount) => set({ principalAmount })}
              error={errors.principalAmount}
            />
          )}
          <MoneyInput
            id="gi-premium"
            label="Premium"
            value={draft.periodicAmount}
            onChange={(periodicAmount) => set({ periodicAmount })}
            error={errors.periodicAmount}
          />
          <PremiumFrequencySelect
            id="gi-frequency"
            value={draft.dueFrequency}
            onChange={(dueFrequency) => set({ dueFrequency })}
          />
          <DateField
            id="gi-due"
            label="Due date"
            value={draft.nextDueDate}
            onChange={(nextDueDate) => set({ nextDueDate })}
            error={errors.nextDueDate}
          />
          <ManagedBySelect id="gi-managed" value={draft.managedBy} onChange={(managedBy) => set({ managedBy })} />
          {/* A vehicle policy insures one vehicle, so neither control applies
              to it. Both are hidden rather than disabled, and what was typed
              stays in the draft — toSaved is what keeps it out of the payload. */}
          {isHealth(draft) && (
            <Field id="gi-cover-type" label="Cover type" error={detailError(errors, 'cover_type')}>
              <select
                id="gi-cover-type"
                value={coverTypeOf(draft)}
                onChange={(event) => set(setDetail(draft, 'cover_type', event.target.value))}
                className={inputClass()}
                {...fieldErrorProps('gi-cover-type', detailError(errors, 'cover_type'))}
              >
                {COVER_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {/* Beside the cover type and the covered list rather than leading
              the grid, because with two member-shaped controls in one form the
              question that matters is which of them decides who is messaged.
              The label and the hint answer it; the routing already did. */}
          <MemberSelect
            id="gi-member"
            label="Policyholder"
            // Not "gets the reminder": an externally managed policy reminds
            // nobody but the advisor. What the field decides is who it *can*
            // reach, which is the thing the covered list does not do.
            hint={
              isHealth(draft)
                ? 'The only client a reminder can reach; covered people get none.'
                : 'The only client a reminder can reach.'
            }
            members={members}
            value={draft.memberId}
            onChange={(memberId) => set({ memberId })}
            error={errors.memberId}
          />
          {/* Only health sends a covered list, so only health can be rejected
              over one — but within health the control still renders its error
              slot on every cover type, including the one that lists nobody.
              See CoveredMembers. */}
          {isHealth(draft) && (
            <CoveredMembers
              id="gi-covered"
              members={members}
              coverType={coverTypeOf(draft)}
              value={draft.coveredMembers}
              onChange={(coveredMembers) => set({ coveredMembers })}
              errors={errors}
            />
          )}
        </>
      )}
      renderDetails={(draft, set, errors) => (
        <>
          {/* Health insures people, named above, so it has no asset to give.
              Kept while it carries a rejection, as Coverage is. */}
          {(!isHealth(draft) || detailError(errors, 'insured_asset')) && (
            <TextField
              id="gi-asset"
              required
              label="Insured asset"
              value={detail(draft, 'insured_asset')}
              onChange={(value) => set(setDetail(draft, 'insured_asset', value))}
              error={detailError(errors, 'insured_asset')}
              placeholder="Vehicle number, or what is insured"
            />
          )}
          <TextField
            id="gi-policy-type"
            required
            label="Policy type"
            value={detail(draft, 'policy_type')}
            onChange={(value) => set(setDetail(draft, 'policy_type', value))}
            error={detailError(errors, 'policy_type')}
            placeholder="Floater, comprehensive…"
          />
          <TextField
            id="gi-policy-number"
            label="Policy number"
            value={detail(draft, 'policy_number')}
            onChange={(value) => set(setDetail(draft, 'policy_number', value))}
            error={detailError(errors, 'policy_number')}
            mono
          />
          <TextField
            id="gi-institution"
            label="Insurer"
            value={draft.institution}
            onChange={(institution) => set({ institution })}
          />
          <RemindersToggle
            id="gi-reminders"
            checked={draft.remindersEnabled}
            onChange={(remindersEnabled) => set({ remindersEnabled })}
          />
        </>
      )}
      toDraft={toHoldingDraft}
      emptyDraft={() => {
        const base = emptyHoldingDraft()
        // sub_category is required by the schema, so a new row starts valid
        // rather than failing on a field the advisor never saw as empty.
        return { ...base, details: { sub_category: 'health' } }
      }}
      onSave={(draft, id) => {
        const input = toSaved(draft)
        return id === null ? createHolding(familyId, input) : updateHolding(id, familyId, input)
      }}
      onDelete={(id) => deleteHolding(id, familyId)}
      deleteConfirm={(row) => ({
        title: `Delete ${row.label}?`,
        body: 'This hides the policy and stops its reminders.',
      })}
      addLabel="Add policy"
      emptyMessage="No general insurance recorded."
    />
  )
}

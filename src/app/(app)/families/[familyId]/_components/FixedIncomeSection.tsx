'use client'

import { EditableSection, SNUG } from '@/components/ledger/EditableSection'
import { Field, NumberField, TextField } from '@/components/ledger/Field'
import { ManagedByPill } from '@/components/ledger/ManagedByPill'
import { Amount, Missing } from '@/components/ledger/Missing'
import { MemberSelect, memberName } from '@/components/ledger/MemberSelect'
import { MoneyInput } from '@/components/ledger/MoneyInput'
import { DateField } from '@/components/ledger/DateField'
import { fieldErrorProps } from '@/components/ledger/FieldError'
import { inputClass } from '@/components/ui/styles'
import { calculatedMaturity, interestPerPayout } from '@/lib/domain/investments'
import { formatINR } from '@/lib/domain/money'
import { formatDMY } from '@/lib/domain/dates'
import type { DueFrequency, Holding, Member } from '@/lib/queries/families'
import type { ActionResult } from '@/lib/actions/result'
import {
  detail,
  detailError,
  emptyHoldingDraft,
  setDetail,
  toHoldingDraft,
  type HoldingDraft,
} from './holding-draft'
import { CELL, ManagedBySelect, RemindersToggle } from './holding-fields'

type PayoutFrequency = Exclude<DueFrequency, 'one_time'>

const PAYOUT_FREQUENCIES: { value: PayoutFrequency; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'annual', label: 'Yearly' },
]

function payoutFrequencyOf(draft: HoldingDraft): PayoutFrequency {
  return (detail(draft, 'payout_frequency') || 'quarterly') as PayoutFrequency
}

const numberIn = (draft: HoldingDraft, key: string): number | null =>
  detail(draft, key) === '' ? null : Number(detail(draft, key))

function calculated(draft: HoldingDraft): number | null {
  return calculatedMaturity({
    principal: draft.principalAmount,
    ratePercent: numberIn(draft, 'interest_rate'),
    startDate: detail(draft, 'start_date') || null,
    maturityDate: draft.nextDueDate,
    payoutType: detail(draft, 'payout_type') || null,
  })
}

/**
 * The amount shown and used everywhere. A figure typed before this was
 * calculated stands in only while the terms to work one out are missing.
 */
function maturityOf(draft: HoldingDraft): number | null {
  return calculated(draft) ?? numberIn(draft, 'maturity_amount')
}

/**
 * Payout frequency used to be free text ("Quarterly", "Cumulative"). A row
 * still holding that opens with the choice it describes; anything the lists
 * have no word for moves to the remarks rather than being lost.
 */
function toDraft(row: Holding): HoldingDraft {
  const draft = toHoldingDraft(row)
  const typed = detail(draft, 'payout_frequency').trim()
  if (typed === '' || detail(draft, 'payout_type') !== '') return draft

  const details = { ...draft.details }
  delete details.payout_frequency
  const key = typed.toLowerCase().replace(/[\s-]+/g, '_')
  if (key === 'cumulative') return { ...draft, details: { ...details, payout_type: 'cumulative' } }
  const known = PAYOUT_FREQUENCIES.find(
    (option) => option.value === key || option.label.toLowerCase() === typed.toLowerCase(),
  )
  if (known) {
    return { ...draft, details: { ...details, payout_type: 'payout', payout_frequency: known.value } }
  }
  const remarks = [detail(draft, 'remarks'), `Payout: ${typed}`].filter(Boolean).join('. ')
  return { ...draft, details: { ...details, remarks } }
}

/**
 * The due date is the maturity date and nothing else, so it happens once:
 * interest paid along the way is not something to be reminded of.
 */
function toSaved(draft: HoldingDraft) {
  const details = { ...draft.details }
  if (details.payout_type === 'payout') details.payout_frequency = payoutFrequencyOf(draft)
  else delete details.payout_frequency
  if (calculated(draft) !== null) delete details.maturity_amount
  return { ...draft, details, category: 'fixed_income' as const, dueFrequency: 'one_time' as const }
}

function payoutHint(draft: HoldingDraft): string | undefined {
  const rate = numberIn(draft, 'interest_rate')
  if (draft.principalAmount === null || rate === null) return undefined
  return `${formatINR(interestPerPayout(draft.principalAmount, rate, payoutFrequencyOf(draft)))} each time`
}

function maturityHint(draft: HoldingDraft): string {
  if (calculated(draft) === null) return 'Calculated once the amount, rate, dates and payout type are in.'
  return detail(draft, 'payout_type') === 'payout'
    ? 'The invested amount. Interest is paid out along the way.'
    : 'Calculated, with interest compounded quarterly.'
}

export function FixedIncomeSection({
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
      title="Fixed income"
      description="Deposits and bonds. Maturity dates drive reminders here exactly as renewal dates do for insurance."
      columns={[
        { key: 'member', label: 'Member', width: SNUG },
        // Asset type rides under the description rather than in a column of
        // its own: the two are often near-identical ("Bank fixed deposit"),
        // and side by side they squeezed the description onto two lines.
        { key: 'label', label: 'Description' },
        { key: 'institution', label: 'Institution', width: SNUG },
        { key: 'amount', label: 'Invested', width: SNUG, align: 'right' },
        { key: 'maturity', label: 'Maturity', width: SNUG },
        { key: 'managed', label: 'Managed by', width: SNUG },
      ]}
      rows={holdings}
      rowKey={(row) => row.id}
      rowLabel={(row) => row.label}
      renderRead={(row) => {
        const details = (row.details ?? {}) as Record<string, unknown>
        const draft = toDraft(row)
        const maturityAmount = maturityOf(draft)
        const assetType = String(details.asset_type ?? '').trim()
        return (
          <>
            <td className={`whitespace-nowrap ${CELL}`}>{nameOf(row.memberId)}</td>
            <td className={CELL}>
              <span className="font-medium">{row.label}</span>
              {/* Shown only when it adds something the description does not. */}
              {assetType && assetType.toLowerCase() !== row.label.toLowerCase() && (
                <span className="mt-0.5 block text-[11.5px] text-ink-soft">{assetType}</span>
              )}
            </td>
            <td className={`whitespace-nowrap ${CELL}`}>{row.institution ?? <Missing />}</td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              <Amount value={row.principalAmount} />
            </td>
            <td className={`whitespace-nowrap ${CELL} font-mono`}>
              {row.nextDueDate ? formatDMY(row.nextDueDate) : <Missing>No date</Missing>}
              {maturityAmount !== null && (
                <span className="mt-0.5 block text-[11.5px] text-ink-soft">{formatINR(maturityAmount)}</span>
              )}
            </td>
            <td className={`whitespace-nowrap ${CELL}`}>
              <ManagedByPill value={row.managedBy} />
            </td>
          </>
        )
      }}
      renderEdit={(draft, set, errors) => (
        <>
          <MemberSelect
            id="fi-member"
            label="Member"
            members={members}
            value={draft.memberId}
            onChange={(memberId) => set({ memberId })}
            error={errors.memberId}
          />
          <TextField
            id="fi-label"
            required
            label="Description"
            value={draft.label}
            onChange={(label) => set({ label })}
            error={errors.label}
            className="md:col-span-2"
          />
          <ManagedBySelect id="fi-managed" value={draft.managedBy} onChange={(managedBy) => set({ managedBy })} />
          <TextField
            id="fi-asset"
            required
            label="Asset type"
            value={detail(draft, 'asset_type')}
            onChange={(value) => set(setDetail(draft, 'asset_type', value))}
            error={detailError(errors, 'asset_type')}
            placeholder="FD / NCD / Bond"
          />
          <TextField
            id="fi-institution"
            label="Institution"
            value={draft.institution}
            onChange={(institution) => set({ institution })}
          />
          <MoneyInput
            id="fi-amount"
            label="Invested amount"
            value={draft.principalAmount}
            onChange={(principalAmount) => set({ principalAmount })}
            error={errors.principalAmount}
          />
          {/* Maturity lives in next_due_date, never in details.maturity_date:
              two stores for one fact would drift, and only the column feeds
              the reminder engine. */}
          <DateField
            id="fi-maturity"
            label="Maturity date"
            value={draft.nextDueDate}
            onChange={(nextDueDate) => set({ nextDueDate })}
            error={errors.nextDueDate}
          />
        </>
      )}
      renderDetails={(draft, set, errors) => (
        <>
          <DateField
            id="fi-start"
            label="Start date"
            value={detail(draft, 'start_date') || null}
            onChange={(value) => set(setDetail(draft, 'start_date', value ?? undefined))}
            error={detailError(errors, 'start_date')}
          />
          <NumberField
            id="fi-rate"
            label="Interest rate (%)"
            min={0}
            step="0.01"
            value={detail(draft, 'interest_rate')}
            onChange={(value) => set(setDetail(draft, 'interest_rate', value))}
            error={detailError(errors, 'interest_rate')}
          />
          <Field id="fi-payout-type" label="Payout type" error={detailError(errors, 'payout_type')}>
            <select
              id="fi-payout-type"
              value={detail(draft, 'payout_type')}
              onChange={(event) => set(setDetail(draft, 'payout_type', event.target.value))}
              className={inputClass()}
              {...fieldErrorProps('fi-payout-type', detailError(errors, 'payout_type'))}
            >
              {/* Only on older rows that never said; a new one starts cumulative. */}
              {detail(draft, 'payout_type') === '' && <option value="">Not recorded</option>}
              <option value="cumulative">Cumulative</option>
              <option value="payout">Payout</option>
            </select>
          </Field>
          {/* A cumulative deposit pays once, at maturity, so it has no
              frequency to ask for. Kept while it carries a rejection. */}
          {(detail(draft, 'payout_type') === 'payout' || detailError(errors, 'payout_frequency')) && (
            <Field
              id="fi-payout"
              label="Payout frequency"
              hint={payoutHint(draft)}
              error={detailError(errors, 'payout_frequency')}
            >
              <select
                id="fi-payout"
                value={payoutFrequencyOf(draft)}
                onChange={(event) => set(setDetail(draft, 'payout_frequency', event.target.value))}
                className={inputClass()}
                {...fieldErrorProps('fi-payout', detailError(errors, 'payout_frequency'))}
              >
                {PAYOUT_FREQUENCIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <MoneyInput
            id="fi-maturity-amount"
            label="Maturity amount"
            readOnly
            value={maturityOf(draft)}
            hint={maturityHint(draft)}
            error={detailError(errors, 'maturity_amount')}
          />
          <RemindersToggle
            id="fi-reminders"
            checked={draft.remindersEnabled}
            onChange={(remindersEnabled) => set({ remindersEnabled })}
          />
          <TextField
            id="fi-remarks"
            label="Remarks"
            value={detail(draft, 'remarks')}
            onChange={(value) => set(setDetail(draft, 'remarks', value))}
            error={detailError(errors, 'remarks')}
            className="sm:col-span-2"
          />
        </>
      )}
      toDraft={toDraft}
      emptyDraft={() => {
        const base = emptyHoldingDraft()
        return { ...base, dueFrequency: 'one_time', details: { payout_type: 'cumulative' } }
      }}
      onSave={(draft, id) => {
        const input = toSaved(draft)
        return id === null ? createHolding(familyId, input) : updateHolding(id, familyId, input)
      }}
      onDelete={(id) => deleteHolding(id, familyId)}
      deleteConfirm={(row) => ({
        title: `Delete ${row.label}?`,
        body: 'This hides the holding and stops its reminders.',
      })}
      addLabel="Add holding"
      emptyMessage="No fixed income holdings recorded."
    />
  )
}

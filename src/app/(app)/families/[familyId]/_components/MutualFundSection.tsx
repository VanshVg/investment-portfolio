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
import { todayInIndia } from '@/lib/domain/dates'
import { investedToDate } from '@/lib/domain/investments'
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
import { CELL, ManagedBySelect, RemindersToggle } from './holding-fields'

/** Rows saved before the choice existed carry no type, and were all SIPs. */
function isLumpsum(draft: HoldingDraft): boolean {
  return detail(draft, 'investment_type') === 'lumpsum'
}

/** A lumpsum is what was put in; a SIP's total grows with each instalment. */
function investedIn(row: Holding, today: string): number | null {
  const draft = toHoldingDraft(row)
  if (isLumpsum(draft)) return row.principalAmount
  return investedToDate(
    {
      invested: row.principalAmount,
      instalment: row.periodicAmount,
      sipDate: row.anchorDueDate,
      asOf: detail(draft, 'invested_as_of') || null,
    },
    today,
  )
}

/**
 * The form opens on the total as it stands today, and says so in
 * `invested_as_of`. Saving anything on the row therefore fixes the instalments
 * so far at the old SIP amount, and a changed one counts only from here on.
 */
function toDraft(row: Holding, today: string): HoldingDraft {
  const draft = toHoldingDraft(row)
  return {
    ...draft,
    principalAmount: investedIn(row, today),
    details: { ...draft.details, invested_as_of: today },
  }
}

/** What was typed under the other type stays in the draft but is not saved. */
function toSaved(draft: HoldingDraft) {
  const input = { ...draft, category: 'mutual_fund' as const }
  if (!isLumpsum(draft)) {
    return {
      ...input,
      dueFrequency: 'monthly' as const,
      details: { ...draft.details, investment_type: 'sip' },
    }
  }
  const details = { ...draft.details }
  delete details.invested_as_of
  return {
    ...input,
    details,
    periodicAmount: null,
    nextDueDate: null,
    dueFrequency: 'one_time' as const,
    remindersEnabled: false,
  }
}

export function MutualFundSection({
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
  const today = todayInIndia()

  return (
    <EditableSection<Holding, HoldingDraft>
      title="Mutual funds"
      description="What has been invested, against the goal each fund is meant to reach."
      columns={[
        { key: 'member', label: 'Member', width: SNUG },
        { key: 'fund', label: 'Fund' },
        { key: 'sip', label: 'Monthly SIP', width: SNUG, align: 'right' },
        { key: 'value', label: 'Invested', width: SNUG, align: 'right' },
        { key: 'goal', label: 'Target goal', width: SNUG, align: 'right' },
        { key: 'managed', label: 'Managed by', width: SNUG },
      ]}
      rows={holdings}
      rowKey={(row) => row.id}
      rowLabel={(row) => row.label}
      renderRead={(row) => {
        const details = (row.details ?? {}) as Record<string, unknown>
        const goal = typeof details.target_goal === 'number' ? details.target_goal : null
        const lumpsum = details.investment_type === 'lumpsum'
        return (
          <>
            <td className={`whitespace-nowrap ${CELL}`}>{nameOf(row.memberId)}</td>
            <td className={CELL}>
              <span className="font-medium">{row.label}</span>
              <span className="mt-0.5 block text-[11.5px] text-ink-soft">{lumpsum ? 'Lumpsum' : 'SIP'}</span>
            </td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              {lumpsum ? <Missing>One-time</Missing> : <Amount value={row.periodicAmount} />}
            </td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              <Amount value={investedIn(row, today)} />
            </td>
            <td className={`whitespace-nowrap ${CELL} text-right font-mono`}>
              <Amount value={goal} />
            </td>
            <td className={`whitespace-nowrap ${CELL}`}>
              <ManagedByPill value={row.managedBy} />
            </td>
          </>
        )
      }}
      renderEdit={(draft, set, errors) => {
        const goal = detail(draft, 'target_goal')
        const lumpsum = isLumpsum(draft)
        return (
          <>
            <MemberSelect
              id="mf-member"
              label="Member"
              members={members}
              value={draft.memberId}
              onChange={(memberId) => set({ memberId })}
              error={errors.memberId}
            />
            <TextField
              id="mf-label"
            required
              label="Fund name"
              value={draft.label}
              onChange={(label) => set({ label })}
              error={errors.label}
              className="md:col-span-2"
            />
            <ManagedBySelect id="mf-managed" value={draft.managedBy} onChange={(managedBy) => set({ managedBy })} />
            <Field id="mf-type" label="Type" error={detailError(errors, 'investment_type')}>
              <select
                id="mf-type"
                value={lumpsum ? 'lumpsum' : 'sip'}
                onChange={(event) => set(setDetail(draft, 'investment_type', event.target.value))}
                className={inputClass()}
                {...fieldErrorProps('mf-type', detailError(errors, 'investment_type'))}
              >
                <option value="sip">SIP</option>
                <option value="lumpsum">Lumpsum</option>
              </select>
            </Field>
            {!lumpsum && (
              <MoneyInput
                id="mf-sip"
                label="Monthly SIP"
                value={draft.periodicAmount}
                onChange={(periodicAmount) => set({ periodicAmount })}
                error={errors.periodicAmount}
              />
            )}
            <MoneyInput
              id="mf-value"
              label={lumpsum ? 'Amount' : 'Invested amount'}
              hint={lumpsum ? undefined : 'Total so far. Each SIP date adds the SIP.'}
              value={draft.principalAmount}
              onChange={(principalAmount) => set({ principalAmount })}
              error={errors.principalAmount}
            />
            {/* A money figure like the two beside it, so it gets the same ₹
                field; stored in details, where an empty goal is absent. */}
            <MoneyInput
              id="mf-goal"
            required
              label="Target goal"
              value={goal === '' ? null : Number(goal)}
              onChange={(value) => set(setDetail(draft, 'target_goal', value ?? undefined))}
              error={detailError(errors, 'target_goal')}
            />
            {!lumpsum && (
              <DateField
                id="mf-due"
                label="SIP date"
                value={draft.nextDueDate}
                onChange={(nextDueDate) => set({ nextDueDate })}
                error={errors.nextDueDate}
              />
            )}
          </>
        )
      }}
      renderDetails={(draft, set, errors) => (
        <>
          <TextField
            id="mf-folio"
            label="Folio number"
            value={detail(draft, 'folio_number')}
            onChange={(value) => set(setDetail(draft, 'folio_number', value))}
            error={detailError(errors, 'folio_number')}
            mono
          />
          {/* Fund house lives in the top-level institution column, same as
              the insurer/institution field on the other three sections —
              not in details, which would make it the odd one out. */}
          <TextField
            id="mf-house"
            label="Fund house"
            value={draft.institution}
            onChange={(institution) => set({ institution })}
          />
          <NumberField
            id="mf-horizon"
            label="Goal horizon (years)"
            min={1}
            value={detail(draft, 'goal_horizon_years')}
            onChange={(value) => set(setDetail(draft, 'goal_horizon_years', value))}
            error={detailError(errors, 'goal_horizon_years')}
          />
          {/* A lumpsum has no date to be reminded of. */}
          {!isLumpsum(draft) && (
            <RemindersToggle
              id="mf-reminders"
              checked={draft.remindersEnabled}
              onChange={(remindersEnabled) => set({ remindersEnabled })}
            />
          )}
        </>
      )}
      toDraft={(row) => toDraft(row, today)}
      emptyDraft={() => {
        const base = emptyHoldingDraft()
        // A SIP is an auto-debit mandate, not something the advisor chases, so
        // reminders start off. The toggle above turns them on per holding.
        return { ...base, dueFrequency: 'monthly', remindersEnabled: false, details: { invested_as_of: today } }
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
      emptyMessage="No mutual fund holdings recorded."
    />
  )
}

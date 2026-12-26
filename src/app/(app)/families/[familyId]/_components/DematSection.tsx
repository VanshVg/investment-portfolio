'use client'

import { EditableSection, SNUG } from '@/components/ledger/EditableSection'
import { TextField } from '@/components/ledger/Field'
import { ManagedByPill } from '@/components/ledger/ManagedByPill'
import { Missing } from '@/components/ledger/Missing'
import { MemberSelect, memberName } from '@/components/ledger/MemberSelect'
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
import { CELL, ManagedBySelect } from './holding-fields'

/**
 * An account has no amount, date or reminder. These are set on the way out
 * rather than trusted from the row, because the form has no control that could
 * show or fix one that was wrong.
 */
function toSaved(draft: HoldingDraft) {
  return {
    ...draft,
    category: 'demat' as const,
    principalAmount: null,
    periodicAmount: null,
    nextDueDate: null,
    dueFrequency: 'one_time' as const,
    remindersEnabled: false,
  }
}

export function DematSection({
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
  return (
    <EditableSection<Holding, HoldingDraft>
      title="Demat accounts"
      description="Who holds a demat account, and with which company. These carry no due date, so they never raise a reminder."
      columns={[
        { key: 'member', label: 'Member', width: SNUG },
        { key: 'company', label: 'Company name' },
        { key: 'bo', label: 'BO ID', width: SNUG },
        { key: 'managed', label: 'Managed by', width: SNUG },
      ]}
      rows={holdings}
      rowKey={(row) => row.id}
      rowLabel={(row) => row.label}
      renderRead={(row) => (
        <>
          <td className={`whitespace-nowrap ${CELL}`}>{memberName(members, row.memberId)}</td>
          <td className={`${CELL} font-medium`}>{row.label}</td>
          <td className={`whitespace-nowrap ${CELL} font-mono`}>{detail(toHoldingDraft(row), 'bo_id') || <Missing />}</td>
          <td className={`whitespace-nowrap ${CELL}`}>
            <ManagedByPill value={row.managedBy} />
          </td>
        </>
      )}
      renderEdit={(draft, set, errors) => (
        <>
          <TextField
            id="demat-company"
            required
            label="Company name"
            value={draft.label}
            onChange={(label) => set({ label })}
            error={errors.label}
          />
          <MemberSelect
            id="demat-member"
            required
            label="Family member"
            members={members}
            value={draft.memberId}
            onChange={(memberId) => set({ memberId })}
            error={errors.memberId}
          />
          <TextField
            id="demat-bo"
            label="BO ID"
            value={detail(draft, 'bo_id')}
            onChange={(value) => set(setDetail(draft, 'bo_id', value))}
            error={detailError(errors, 'bo_id')}
            placeholder="16 characters"
            mono
          />
          <ManagedBySelect
            id="demat-managed"
            value={draft.managedBy}
            onChange={(managedBy) => set({ managedBy })}
          />
        </>
      )}
      toDraft={toHoldingDraft}
      emptyDraft={emptyHoldingDraft}
      onSave={(draft, id) => {
        const input = toSaved(draft)
        return id === null ? createHolding(familyId, input) : updateHolding(id, familyId, input)
      }}
      onDelete={(id) => deleteHolding(id, familyId)}
      deleteConfirm={(row) => ({
        title: `Delete ${row.label}?`,
        body: 'This hides the demat account.',
      })}
      addLabel="Add demat account"
      emptyMessage="No demat accounts recorded."
    />
  )
}

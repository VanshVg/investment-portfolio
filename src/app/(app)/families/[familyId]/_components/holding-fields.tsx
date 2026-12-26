'use client'

import { CheckboxField, Field } from '@/components/ledger/Field'
import { inputClass } from '@/components/ui/styles'
import type { DueFrequency, ManagedBy } from '@/lib/queries/families'

/**
 * The two controls every holding section carries, defined once. They were
 * byte-identical across four files, and the reminders toggle was already
 * missed from one section once (follow-up T4) — one definition is what
 * stops a fifth copy drifting from the other four.
 */
export function ManagedBySelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: ManagedBy
  onChange: (value: ManagedBy) => void
}) {
  return (
    <Field id={id} label="Managed by">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as ManagedBy)}
        className={inputClass()}
      >
        <option value="self">With us</option>
        <option value="external">External</option>
      </select>
    </Field>
  )
}

export function RemindersToggle({
  id,
  checked,
  onChange,
}: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return <CheckboxField id={id} label="Send reminders" checked={checked} onChange={onChange} />
}

/**
 * How often a premium is paid, in the advisor's words. Fixed income words the
 * same stored values differently — a deposit matures once rather than taking a
 * single premium — so it keeps its own list.
 */
const PREMIUM_FREQUENCIES: { value: DueFrequency; label: string }[] = [
  { value: 'annual', label: 'Yearly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'one_time', label: 'Single premium' },
]

export function PremiumFrequencySelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: DueFrequency
  onChange: (value: DueFrequency) => void
}) {
  return (
    <Field id={id} label="Premium frequency">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as DueFrequency)}
        className={inputClass()}
      >
        {PREMIUM_FREQUENCIES.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** Sits under a premium in the table: the amount is per payment, not per year. */
export function PremiumFrequencyNote({ value }: { value: DueFrequency }) {
  return (
    <span className="mt-0.5 block font-sans text-[11.5px] text-ink-soft">
      {PREMIUM_FREQUENCIES.find((option) => option.value === value)?.label}
    </span>
  )
}

/** Read-mode table cell padding, shared by every holding section. */
export const CELL = 'px-3 py-2.5'

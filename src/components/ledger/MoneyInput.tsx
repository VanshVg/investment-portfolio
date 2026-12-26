'use client'

import { inputClass } from '@/components/ui/styles'
import { Field } from './Field'
import { fieldErrorProps } from './FieldError'

/**
 * Plain numeric entry. Formatting to lakh/crore happens in read mode via
 * formatINR — grouping digits while they are being typed fights the typist.
 */
export function MoneyInput({
  id,
  label,
  value,
  onChange,
  error,
  required,
  hint,
  readOnly,
  labelHidden,
  className,
}: {
  id: string
  label: string
  value: number | null
  /** Not needed on a read-only amount. */
  onChange?: (value: number | null) => void
  error?: string
  required?: boolean
  hint?: string
  /** Shown like any other amount, but worked out rather than typed. */
  readOnly?: boolean
  /** For a list whose column heading already names the amount. */
  labelHidden?: boolean
  className?: string
}) {
  return (
    <Field
      id={id}
      label={label}
      error={error}
      required={required}
      hint={hint}
      labelHidden={labelHidden}
      className={className}
    >
      <div className="relative">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-[13px] text-ink-soft"
        >
          ₹
        </span>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          aria-required={required || undefined}
          value={value ?? ''}
          readOnly={readOnly}
          onChange={(event) => onChange?.(event.target.value === '' ? null : Number(event.target.value))}
          className={`${inputClass()} pl-6 font-mono read-only:bg-paper read-only:text-ink-soft`}
          {...fieldErrorProps(id, error)}
        />
      </div>
    </Field>
  )
}

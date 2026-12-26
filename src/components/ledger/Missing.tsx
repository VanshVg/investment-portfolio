import { formatINR } from '@/lib/domain/money'

/**
 * Stands where a value would be, in words that say what is absent ("No date",
 * "Not added"). Quieter than a real value, and never in the figures' font.
 */
export function Missing({ children = 'Not added' }: { children?: string }) {
  return <span className="whitespace-nowrap font-sans text-ink-soft">{children}</span>
}

/** An amount, or that there is none: ₹0 would claim one had been entered. */
export function Amount({ value }: { value: number | null }) {
  return value === null ? <Missing /> : <>{formatINR(value)}</>
}

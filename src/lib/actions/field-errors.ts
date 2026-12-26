/**
 * Rules that read two fields but report on one. Changing the other field can
 * settle the error just as well, so it clears it too.
 */
const ALSO_SETTLES: Record<string, string> = {
  'details.term_years': 'details.premium_paying_term_years',
  'details.sub_category': 'details.insured_asset',
  nextDueDate: 'details.start_date',
  mobile: 'whatsappConsent',
  newPassword: 'confirmPassword',
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Paths the patch really changes; a field written back as it was is not one. */
function changedPaths(before: object, patch: object): string[] {
  const old = before as Record<string, unknown>
  return Object.entries(patch).flatMap(([key, value]) => {
    if (same(old[key], value)) return []
    if (key !== 'details') return [key]
    const was = (old.details ?? {}) as Record<string, unknown>
    const now = (value ?? {}) as Record<string, unknown>
    return [...new Set([...Object.keys(was), ...Object.keys(now)])]
      .filter((name) => !same(was[name], now[name]))
      .map((name) => `details.${name}`)
  })
}

/**
 * The errors still worth showing after an edit. A message about a value that
 * is no longer in the box reads as though the new value were wrong too; the
 * next save checks it again either way.
 */
export function withoutSettled(
  errors: Record<string, string>,
  before: object,
  patch: object,
): Record<string, string> {
  const settled = changedPaths(before, patch).flatMap((path) =>
    path in ALSO_SETTLES ? [path, ALSO_SETTLES[path]] : [path],
  )
  const kept = Object.entries(errors).filter(
    ([key]) => !settled.some((path) => key === path || key.startsWith(`${path}.`)),
  )
  return kept.length === Object.keys(errors).length ? errors : Object.fromEntries(kept)
}

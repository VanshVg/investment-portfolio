import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/db/types.generated'

/** One person a health policy covers, with their own sum insured. */
export interface CoveredMember {
  memberId: string
  amount: number | null
}

/**
 * The covered people for every holding in a household, keyed by holding id.
 * Ordered by `position`, which the replace function stamps from the array it
 * was handed, so the display order is the insurer's own policy schedule order.
 * Not by `created_at`: the whole set is written in one statement, so every row
 * of it shares a timestamp and that key is a tie. Removed members are
 * deliberately kept: the row still says who was covered, and the UI labels
 * them (decision D2).
 */
export async function listCoveredMembers(
  client: SupabaseClient<Database>,
  familyId: string,
): Promise<Map<string, CoveredMember[]>> {
  const { data, error } = await client
    .from('holding_covered_members')
    .select('holding_id, member_id, amount')
    .eq('family_id', familyId)
    .order('position', { ascending: true })
  if (error) throw new Error(`covered member listing failed: ${error.message}`)

  const byHolding = new Map<string, CoveredMember[]>()
  for (const row of data ?? []) {
    const list = byHolding.get(row.holding_id) ?? []
    list.push({
      memberId: row.member_id,
      // numeric(14,2) arrives as a string from PostgREST; summing strings concatenates.
      amount: row.amount === null ? null : Number(row.amount),
    })
    byHolding.set(row.holding_id, list)
  }
  return byHolding
}

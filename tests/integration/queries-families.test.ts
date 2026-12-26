import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { adminClient, ensureUser, signedInClient } from '../helpers/db'
import { listCoveredMembers } from '@/lib/queries/covered-members'
import {
  getFamily,
  listFamilies,
  listFamiliesPage,
  listHoldings,
  listMembers,
} from '@/lib/queries/families'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/db/types.generated'

const EMAIL = 'queries-admin@example.test'
const PASSWORD = 'test-password-123'

let client: SupabaseClient<Database>
let advisorId: string
let familyId: string

// Cascades away the shared 'Query Fixture Household' family along with the
// member and holdings the tests below created against it, so repeated local
// runs don't accumulate orphaned fixture data.
afterAll(async () => {
  await adminClient().from('families').delete().eq('id', familyId)
})

describe('family queries', () => {
  beforeAll(async () => {
    const user = await ensureUser(EMAIL, PASSWORD, 'admin')
    advisorId = user!.id
    client = (await signedInClient(EMAIL, PASSWORD)) as SupabaseClient<Database>

    const { data, error } = await client
      .from('families')
      .insert({ name: 'Query Fixture Household', owner_advisor_id: advisorId, head_name: 'Rakesh' })
      .select()
      .single()
    if (error) throw new Error(error.message)
    familyId = data!.id

    await client
      .from('family_members')
      .insert({ family_id: familyId, name: 'Rakesh', relation: 'self' })

    await client.from('holdings').insert([
      {
        family_id: familyId,
        category: 'life_insurance',
        label: 'HDFC Click2Protect',
        next_due_date: '2027-03-12',
        reminders_enabled: true,
      },
      {
        family_id: familyId,
        category: 'fixed_income',
        label: 'SBI FD',
        next_due_date: '2026-11-01',
        reminders_enabled: false,
      },
    ])
  })

  it('summarises a family with counts and the earliest reminding due date', async () => {
    const { families } = await listFamilies(client, { search: 'Query Fixture' })
    const row = families.find((r) => r.id === familyId)
    expect(row).toBeDefined()
    expect(row!.memberCount).toBe(1)
    expect(row!.holdingCount).toBe(2)
    // The FD is earlier but has reminders disabled, so it must not win.
    expect(row!.nextDueDate).toBe('2027-03-12')
  })

  it('returns null for a family that does not exist', async () => {
    expect(await getFamily(client, '00000000-0000-0000-0000-000000000000')).toBeNull()
  })

  it('returns null for a malformed id rather than throwing', async () => {
    // A stale bookmark or a hand-edited URL must land on the not-found page,
    // not the generic error page with a retry that can never succeed.
    expect(await getFamily(client, 'not-a-uuid')).toBeNull()
  })

  it('reads one family with its numeric fields as numbers', async () => {
    const family = await getFamily(client, familyId)
    expect(family!.name).toBe('Query Fixture Household')
    expect(family!.goalHorizonYears).toBe(8)
    expect(family!.assumedCagr).toBe(12)
  })

  it('lists members of a family', async () => {
    const members = await listMembers(client, familyId)
    expect(members.map((m) => m.name)).toContain('Rakesh')
  })

  it('returns every category in one call', async () => {
    const holdings = await listHoldings(client, familyId)
    expect(holdings.map((h) => h.category).sort()).toEqual(['fixed_income', 'life_insurance'])
  })

  it('does not break when the search term contains PostgREST filter syntax', async () => {
    // A comma or parenthesis would otherwise be parsed as filter grammar.
    const { families } = await listFamilies(client, { search: 'Patel, (Ahmedabad)' })
    expect(families).toBeInstanceOf(Array)
  })

  describe('wildcard characters in the search term', () => {
    let literalId: string
    let decoyId: string

    beforeAll(async () => {
      // `_` is an ilike single-character wildcard: unsanitised, searching
      // "Zqvex A_B" also matches "Zqvex AmBani..." because "A" + any single
      // character + "B" is present as "AmB" inside it. The literal-space name
      // is the only one that should ever match.
      const { data: literal } = await adminClient()
        .from('families')
        .insert({ name: 'Zqvex A B Sanitise Probe', owner_advisor_id: advisorId })
        .select()
        .single()
      literalId = literal!.id

      const { data: decoy } = await adminClient()
        .from('families')
        .insert({ name: 'Zqvex AmBani Sanitise Probe', owner_advisor_id: advisorId })
        .select()
        .single()
      decoyId = decoy!.id
    })

    afterAll(async () => {
      await adminClient().from('families').delete().in('id', [literalId, decoyId])
    })

    it('does not let an underscore in the search term act as an ilike wildcard', async () => {
      const { families } = await listFamilies(client, { search: 'Zqvex A_B' })
      expect(families.map((r) => r.id)).toEqual([literalId])
    })

    it('does not let a percent sign in the search term act as an ilike wildcard', async () => {
      const { families } = await listFamilies(client, { search: 'Zqvex A%B' })
      expect(families.map((r) => r.id)).toEqual([literalId])
    })

    it('does not let an asterisk in the search term alias to an ilike wildcard', async () => {
      // PostgREST treats `*` as an alias for `%` in ilike filters.
      const { families } = await listFamilies(client, { search: 'Zqvex A*B' })
      expect(families.map((r) => r.id)).toEqual([literalId])
    })
  })

  describe('truncation guard', () => {
    let probeIds: string[] = []

    beforeAll(async () => {
      const admin = adminClient()
      const { data: a } = await admin
        .from('families')
        .insert({ name: 'Zzyx Truncation Probe A', owner_advisor_id: advisorId })
        .select()
        .single()
      const { data: b } = await admin
        .from('families')
        .insert({ name: 'Zzyx Truncation Probe B', owner_advisor_id: advisorId })
        .select()
        .single()
      probeIds = [a!.id, b!.id]
    })

    afterAll(async () => {
      await adminClient().from('families').delete().in('id', probeIds)
    })

    it('is false when every matching row was returned', async () => {
      const { families, truncated } = await listFamilies(client, { search: 'Zzyx Truncation Probe' })
      expect(families.length).toBe(2)
      expect(truncated).toBe(false)
    })

    it('is true when the row cap returns fewer rows than actually matched', async () => {
      // Forcing the real 1000-row PostgREST cap would mean inserting 1000
      // fixture rows. Capping `maxRows` down below the two fixtures above
      // exercises the exact same "count exceeds returned rows" branch
      // without the database bloat.
      const { families, truncated } = await listFamilies(client, {
        search: 'Zzyx Truncation Probe',
        maxRows: 1,
      })
      expect(families.length).toBe(1)
      expect(truncated).toBe(true)
    })
  })
})

describe('listFamiliesPage', () => {
  const PREFIX = 'PagingProbe'
  let probeIds: string[] = []

  beforeAll(async () => {
    const user = await ensureUser(EMAIL, PASSWORD, 'admin')
    const pagingClient = (await signedInClient(EMAIL, PASSWORD)) as SupabaseClient<Database>
    const { data, error } = await adminClient()
      .from('families')
      .insert(
        ['E', 'B', 'D', 'A', 'C'].map((letter) => ({
          name: `${PREFIX} ${letter}`,
          owner_advisor_id: user!.id,
        })),
      )
      .select('id')
    if (error) throw new Error(error.message)
    probeIds = data!.map((row) => row.id)
    client = pagingClient
  })

  afterAll(async () => {
    await adminClient().from('families').delete().in('id', probeIds)
  })

  it('returns one page of the search, in name order, with the total', async () => {
    const first = await listFamiliesPage(client, { search: PREFIX, page: 1, pageSize: 2 })
    expect(first).toMatchObject({ total: 5, page: 1, pageSize: 2 })
    expect(first.rows.map((family) => family.name)).toEqual([`${PREFIX} A`, `${PREFIX} B`])

    const third = await listFamiliesPage(client, { search: PREFIX, page: 3, pageSize: 2 })
    expect(third.rows.map((family) => family.name)).toEqual([`${PREFIX} E`])
  })

  it('serves the last page for a page past the end', async () => {
    const result = await listFamiliesPage(client, { search: PREFIX, page: 40, pageSize: 2 })
    expect(result.page).toBe(3)
    expect(result.rows.map((family) => family.name)).toEqual([`${PREFIX} E`])
  })

  it('summarises each family the same way as the full list', async () => {
    const [paged, full] = await Promise.all([
      listFamiliesPage(client, { search: PREFIX, page: 1, pageSize: 5 }),
      listFamilies(client, { search: PREFIX }),
    ])
    expect(paged.rows).toEqual(full.families)
  })
})

describe('covered members on holdings', () => {
  let coverClient: SupabaseClient<Database>
  let familyA: string
  let familyB: string
  let healthId: string
  let bareId: string
  let otherFamilyHoldingId: string
  let members: Record<string, string> = {}

  beforeAll(async () => {
    const user = await ensureUser(EMAIL, PASSWORD, 'admin')
    coverClient = (await signedInClient(EMAIL, PASSWORD)) as SupabaseClient<Database>
    const admin = adminClient()

    const fam = async (name: string) => {
      const { data, error } = await admin
        .from('families')
        .insert({ name, owner_advisor_id: user!.id })
        .select('id')
        .single()
      if (error) throw new Error(error.message)
      return data!.id
    }
    familyA = await fam('Cover Probe A')
    familyB = await fam('Cover Probe B')

    const { data: ms, error: mErr } = await admin
      .from('family_members')
      .insert([
        { family_id: familyA, name: 'Asha', relation: 'self' },
        { family_id: familyA, name: 'Bharat', relation: 'spouse' },
        { family_id: familyA, name: 'Chirag', relation: 'son' },
        { family_id: familyB, name: 'Dev', relation: 'self' },
      ])
      .select('id, name')
    if (mErr) throw new Error(mErr.message)
    members = Object.fromEntries(ms!.map((m) => [m.name, m.id]))

    const { data: hs, error: hErr } = await admin
      .from('holdings')
      .insert([
        { family_id: familyA, category: 'general_insurance', label: 'Family Floater' },
        { family_id: familyA, category: 'fixed_income', label: 'Bare FD' },
        { family_id: familyB, category: 'general_insurance', label: 'Other Floater' },
      ])
      .select('id, label')
    if (hErr) throw new Error(hErr.message)
    const byLabel = Object.fromEntries(hs!.map((h) => [h.label, h.id]))
    healthId = byLabel['Family Floater']
    bareId = byLabel['Bare FD']
    otherFamilyHoldingId = byLabel['Other Floater']

    // Written through the replace function, in one call, because that is the
    // only shape production ever writes: every row in a batch shares the
    // transaction's created_at, so the order below can only come back from the
    // position the function stamps.
    const cover = async (holding_id: string, rows: [string, number | null][]) => {
      const { error } = await coverClient.rpc('replace_holding_covered_members', {
        p_holding_id: holding_id,
        p_rows: rows.map(([name, amount]) => ({ member_id: members[name], amount })),
      })
      if (error) throw new Error(error.message)
    }
    await cover(healthId, [
      ['Chirag', 200000],
      ['Asha', 500000],
      ['Bharat', null],
    ])
    await cover(otherFamilyHoldingId, [['Dev', 300000]])
  })

  afterAll(async () => {
    await adminClient().from('families').delete().in('id', [familyA, familyB])
  })

  it('returns the covered people on a health holding, in insertion order', async () => {
    const holdings = await listHoldings(coverClient, familyA)
    const health = holdings.find((h) => h.id === healthId)!
    expect(health.coveredMembers).toEqual([
      { memberId: members['Chirag'], amount: 200000 },
      { memberId: members['Asha'], amount: 500000 },
      { memberId: members['Bharat'], amount: null },
    ])
    // numeric arrives as a string from PostgREST; it must be a real number.
    expect(typeof health.coveredMembers[0].amount).toBe('number')
  })

  it('returns an empty list for a holding with no covered people', async () => {
    const holdings = await listHoldings(coverClient, familyA)
    expect(holdings.find((h) => h.id === bareId)!.coveredMembers).toEqual([])
  })

  it('omits covered rows belonging to another family', async () => {
    // Asserted against listCoveredMembers itself, not through listHoldings:
    // family B's rows are keyed by a holding family A never returns, so going
    // via listHoldings would pass whether or not the family_id filter were
    // there at all. The map is what the filter actually shapes.
    const byHolding = await listCoveredMembers(coverClient, familyA)
    expect(byHolding.has(healthId)).toBe(true)
    expect(byHolding.has(otherFamilyHoldingId)).toBe(false)
    const all = [...byHolding.values()].flatMap((list) => list.map((c) => c.memberId))
    expect(all).not.toContain(members['Dev'])
  })

  it('still returns covered people when the member has been soft-deleted', async () => {
    await adminClient()
      .from('family_members')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', members['Asha'])
    const holdings = await listHoldings(coverClient, familyA)
    const ids = holdings.find((h) => h.id === healthId)!.coveredMembers.map((c) => c.memberId)
    expect(ids).toContain(members['Asha'])
  })
})

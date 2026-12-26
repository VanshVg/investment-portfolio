import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminClient, ensureUser, signedInClient } from '../helpers/db'

const ADMIN_EMAIL = 'covered-members-admin@example.test'
const CLIENT_EMAIL = 'covered-members-client@example.test'
const PASSWORD = 'test-password-123'

const admin = adminClient()
let advisorId: string
let adminSession: SupabaseClient
let clientSession: SupabaseClient
const familyIds: string[] = []

async function family(name: string) {
  const { data: fam } = await admin
    .from('families')
    .insert({ name, owner_advisor_id: advisorId })
    .select('id')
    .single()
  familyIds.push(fam!.id)
  const members: string[] = []
  for (const n of ['A', 'B', 'C']) {
    const { data } = await admin
      .from('family_members')
      .insert({ family_id: fam!.id, name: `${name} ${n}`, relation: 'self' })
      .select('id')
      .single()
    members.push(data!.id)
  }
  const { data: holding } = await admin
    .from('holdings')
    .insert({
      family_id: fam!.id,
      category: 'general_insurance',
      label: `${name} health`,
    })
    .select('id')
    .single()
  return { familyId: fam!.id as string, members, holdingId: holding!.id as string }
}

async function coveredIds(holdingId: string): Promise<string[]> {
  const { data } = await admin
    .from('holding_covered_members')
    .select('member_id')
    .eq('holding_id', holdingId)
  return (data ?? []).map((r) => r.member_id).sort()
}

beforeAll(async () => {
  const user = await ensureUser(ADMIN_EMAIL, PASSWORD, 'admin')
  advisorId = user!.id
  await ensureUser(CLIENT_EMAIL, PASSWORD, 'client')
  adminSession = await signedInClient(ADMIN_EMAIL, PASSWORD)
  clientSession = await signedInClient(CLIENT_EMAIL, PASSWORD)
})

afterAll(async () => {
  if (familyIds.length) await admin.from('families').delete().in('id', familyIds)
})

describe('holding_covered_members', () => {
  it('accepts a covered member from the holding’s own family', async () => {
    const f = await family('Covered ok')
    const { error } = await admin.from('holding_covered_members').insert({
      holding_id: f.holdingId,
      family_id: f.familyId,
      member_id: f.members[0],
      amount: 500000,
      position: 0,
    })
    expect(error).toBeNull()
    expect(await coveredIds(f.holdingId)).toEqual([f.members[0]])
  })

  it('rejects a member belonging to a different family', async () => {
    const f = await family('Covered home')
    const other = await family('Covered away')
    const { error } = await admin.from('holding_covered_members').insert({
      holding_id: f.holdingId,
      family_id: f.familyId,
      member_id: other.members[0],
      position: 0,
    })
    expect(error?.code).toBe('23503')
    expect(await coveredIds(f.holdingId)).toEqual([])
  })

  it('rejects the same member twice on one holding', async () => {
    const f = await family('Covered dup')
    const row = { holding_id: f.holdingId, family_id: f.familyId, member_id: f.members[0], position: 0 }
    expect((await admin.from('holding_covered_members').insert(row)).error).toBeNull()
    const { error } = await admin.from('holding_covered_members').insert(row)
    expect(error?.code).toBe('23505')
  })

  it('replaces the whole covered set in one call', async () => {
    const f = await family('Covered replace')
    await admin.from('holding_covered_members').insert(
      f.members.map((member_id, position) => ({
        holding_id: f.holdingId,
        family_id: f.familyId,
        member_id,
        position,
      })),
    )
    const { data, error } = await adminSession.rpc('replace_holding_covered_members', {
      p_holding_id: f.holdingId,
      p_rows: [{ member_id: f.members[1], amount: 250000 }],
    })
    expect(error).toBeNull()
    expect(data).toBe(1)
    const { data: rows } = await admin
      .from('holding_covered_members')
      .select('member_id, amount')
      .eq('holding_id', f.holdingId)
    expect(rows).toEqual([{ member_id: f.members[1], amount: 250000 }])
  })

  it('stamps the order the rows were supplied in, not the order they land in', async () => {
    const f = await family('Covered order')
    // Rotated out of the order the members were created in, and out of their
    // alphabetical order, so neither a planner accident nor a sort on some
    // other column can pass this. Every row written by one call shares a
    // single created_at, which is why position exists at all.
    const supplied = [f.members[2], f.members[0], f.members[1]]
    const { error } = await adminSession.rpc('replace_holding_covered_members', {
      p_holding_id: f.holdingId,
      p_rows: supplied.map((member_id) => ({ member_id, amount: null })),
    })
    expect(error).toBeNull()
    const { data: rows } = await admin
      .from('holding_covered_members')
      .select('member_id, position')
      .eq('holding_id', f.holdingId)
      .order('position', { ascending: true })
    expect(rows).toEqual(supplied.map((member_id, position) => ({ member_id, position })))
  })

  it('leaves the previous set intact when a row in the call is invalid', async () => {
    const f = await family('Covered atomic')
    const other = await family('Covered atomic away')
    await admin.from('holding_covered_members').insert(
      f.members.map((member_id, position) => ({
        holding_id: f.holdingId,
        family_id: f.familyId,
        member_id,
        position,
      })),
    )
    const { error } = await adminSession.rpc('replace_holding_covered_members', {
      p_holding_id: f.holdingId,
      p_rows: [
        { member_id: f.members[0], amount: null },
        { member_id: other.members[0], amount: null },
      ],
    })
    expect(error?.code).toBe('23503')
    expect(await coveredIds(f.holdingId)).toEqual([...f.members].sort())
  })

  it('raises on a null or non-array p_rows instead of emptying the set', async () => {
    const f = await family('Covered null guard')
    await admin.from('holding_covered_members').insert(
      f.members.map((member_id, position) => ({
        holding_id: f.holdingId,
        family_id: f.familyId,
        member_id,
        position,
      })),
    )
    for (const p_rows of [null, { member_id: f.members[0] }]) {
      const { error } = await adminSession.rpc('replace_holding_covered_members', {
        p_holding_id: f.holdingId,
        p_rows,
      })
      expect(error?.message).toMatch(/p_rows must be a JSON array/)
      expect(await coveredIds(f.holdingId)).toEqual([...f.members].sort())
    }
  })

  it('clears the set when given an explicit empty array', async () => {
    const f = await family('Covered clear')
    await admin.from('holding_covered_members').insert({
      holding_id: f.holdingId,
      family_id: f.familyId,
      member_id: f.members[0],
      position: 0,
    })
    const { data, error } = await adminSession.rpc('replace_holding_covered_members', {
      p_holding_id: f.holdingId,
      p_rows: [],
    })
    expect(error).toBeNull()
    expect(data).toBe(0)
    expect(await coveredIds(f.holdingId)).toEqual([])
  })

  it('is not readable by a client-role account', async () => {
    const f = await family('Covered rls')
    await admin.from('holding_covered_members').insert({
      holding_id: f.holdingId,
      family_id: f.familyId,
      member_id: f.members[0],
      position: 0,
    })
    const { data, error } = await clientSession
      .from('holding_covered_members')
      .select('id')
      .eq('holding_id', f.holdingId)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

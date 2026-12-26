# Health Cover Members Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a health policy name every person it covers, with an amount each under multi-individual cover, without changing who receives a reminder.

**Architecture:** A `holding_covered_members` join table carries the covered people and their amounts; `holdings.member_id` keeps its current meaning and is now explicitly the policyholder, which is why the routing code needs no change at all. Cover type lives in the `general_insurance` details JSON as an optional enum, so no existing row becomes invalid. The covered set is replaced through one database function so a failed save cannot delete rows without re-inserting them.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Zod, Supabase (Postgres + RLS), Vitest.

**Spec:** `docs/specs/2026-11-02-health-cover-members-design.md`

## Global Constraints

- Nothing in the repository — commit messages, comments, docs — may reference Claude, Anthropic, or AI authorship (`CLAUDE.md`).
- Reminders reach the advisor and the policyholder only. A covered person who is not the policyholder is never a recipient.
- No existing policy may change who it messages as a result of this work.
- No new field may be required on a row shape that already exists in the database.
- `holdings.member_id` stays nullable, on health as everywhere else. `MemberSelect` keeps rendering null as "Whole family".
- Amounts are `numeric(14, 2)`: at most `LARGEST_AMOUNT` (999,999,999,999.99) and two decimal places, via `amountRules` in `src/lib/validation/fields.ts`.
- Dates are stored ISO `yyyy-mm-dd`; DD-MM-YYYY is display only.
- Work collects on `develop`. Merging to `main` deploys, so the migration must be applied to the hosted database with `npx supabase db push` **before** that merge — see Task 8.
- Never run `supabase db reset` or `npm run db:seed` — the local database holds demo data.

## Review Focus

Input classes the spec implies that no task's own happy-path tests would reach. Each has a test added to the task that owns the code.

1. **The same member listed twice in one submission** — the unique constraint would surface as `23505`, which `result.ts` maps to "That record already exists.", a message that names nothing the advisor can fix. Expect rejection at validation with a message about the duplicate. *(Task 2)*
2. **An amount supplied for a covered person while cover type is floater** — a floater has one shared sum, so a per-person amount must not be quietly stored and then reappear when the advisor switches to multi-individual. Expect the amount dropped on the way in. *(Task 3)*
3. **A covered list long enough to be a paste or an importer bug** — nothing bounds the array, and the importer is the expected future writer. Expect a bound with a clear message. *(Task 2)*
4. **Multi-individual where every amount is blank** — the Coverage column must read "—", not "₹0", which would assert a policy covers nothing. *(Task 7)*
5. **The policyholder removed from the family while also covered** — the row stays, marked removed, and the policy still queues advisor-only rather than messaging a removed member. *(Task 5)*

---

## File Structure

**Create**
- `supabase/migrations/20261102090000_holding_covered_members.sql` — table, constraints, RLS, and the replace function.
- `src/lib/queries/covered-members.ts` — reading covered rows for a family, and the type they produce.
- `src/app/(app)/families/[familyId]/_components/CoveredMembers.tsx` — the covered-people control and the per-person amount table.
- `tests/integration/holding-covered-members.test.ts`
- `tests/unit/validation/covered-members.test.ts`
- `tests/unit/components/covered-members.test.tsx`

**Modify**
- `src/lib/validation/holdings.ts` — `cover_type` on `generalInsuranceDetails`, `coveredMembers` on `holdingBase`.
- `src/app/(app)/families/[familyId]/holding-actions.ts` — write the covered set after the holding write.
- `src/lib/queries/families.ts:245-278` — `listHoldings` loads covered rows; `Holding` gains `coveredMembers`.
- `src/app/(app)/families/[familyId]/_components/GeneralInsuranceSection.tsx` — cover type, the covered control, the read-mode second line and the Coverage total.
- `src/app/(app)/families/[familyId]/_components/holding-draft.ts` — carry `coveredMembers` through the draft.
- `tests/integration/holding-actions.test.ts`, `tests/integration/queries-families.test.ts`, `tests/integration/sweep.test.ts`, `tests/integration/soft-delete.test.ts`.

---

### Task 1: The join table and its replace function

**Files:**
- Create: `supabase/migrations/20261102090000_holding_covered_members.sql`
- Test: `tests/integration/holding-covered-members.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: table `public.holding_covered_members` with columns `id uuid pk`, `holding_id uuid not null`, `family_id uuid not null`, `member_id uuid not null`, `amount numeric(14,2) null`, `position integer not null`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`. Unique on `(holding_id, member_id)`. `position` is the display order, stamped by the replace function from the array it is handed (`jsonb_array_elements … with ordinality`): it cannot be `created_at`, because the whole set is written in one statement and every row of it shares one timestamp. Function `public.replace_holding_covered_members(p_holding_id uuid, p_rows jsonb) returns integer` — returns the number of rows written.

Same-family is enforced declaratively rather than by a trigger: the table carries `family_id` and composite foreign keys `(family_id, holding_id) → holdings (family_id, id)` and `(family_id, member_id) → family_members (family_id, id)`. Those parents need unique constraints on `(family_id, id)`, which this migration adds. Both are trivially satisfied because `id` is already each table's primary key, so they cannot fail on existing data. This is the declarative fix for the class of bug follow-up T8 records against `holdings.member_id`.

`p_rows` is a JSON array of `{"member_id": uuid, "amount": number|null}`. The function deletes the holding's existing rows and inserts the supplied ones in one body, so the set is never left empty by a failure. Declare it `security invoker` and `set search_path = ''` so the caller's RLS applies, matching `withdraw_consent_by_reply` in `20260930090000_whatsapp.sql`.

- [ ] **Step 1: Write the failing test**

In `tests/integration/holding-covered-members.test.ts`, following the `adminClient` / `signedInClient` setup used by `tests/integration/soft-delete.test.ts`:

```ts
it('accepts a covered member from the holding’s own family')
it('rejects a member belonging to a different family')      // composite FK violation
it('rejects the same member twice on one holding')          // unique violation
it('replaces the whole covered set in one call', async () => {
  // seed three covered rows, call the function with one
  // expect exactly that one row to remain, and the count returned to be 1
})
it('leaves the previous set intact when a row in the call is invalid', async () => {
  // call with one valid and one foreign-family member
  // expect a thrown error AND the original three rows still present
})
it('is not readable by a client-role account')               // RLS
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/integration/holding-covered-members.test.ts`
Expected: FAIL — relation "holding_covered_members" does not exist.

- [ ] **Step 3: Write the migration**

Create the table, constraints, indexes on `holding_id` and `member_id`, the admin-only RLS policy through `(select public.is_admin())` exactly as `holdings` does, the `updated_at` trigger via `public.touch_updated_at()`, and the function.

- [ ] **Step 4: Apply it locally and regenerate types**

Run: `npx supabase migration up --local` then `npm run db:types`
Expected: the migration applies; `src/lib/db/types.generated.ts` gains the table.
Do **not** run `supabase db reset`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/integration/holding-covered-members.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261102090000_holding_covered_members.sql src/lib/db/types.generated.ts tests/integration/holding-covered-members.test.ts
git commit -m "feat: add a covered-members table for health policies"
```

---

### Task 2: Cover type and the covered list at the input boundary

**Files:**
- Modify: `src/lib/validation/holdings.ts`
- Create: `tests/unit/validation/covered-members.test.ts`

**Interfaces:**
- Consumes: `amountRules`, `MAX_LENGTH` from `src/lib/validation/fields.ts`.
- Produces: `generalInsuranceDetails.cover_type` — `z.enum(['individual', 'multi_individual', 'floater']).optional()`. `holdingBase.coveredMembers` — `z.array(z.object({ memberId: z.string().uuid(...), amount: <the existing optionalAmount> })).max(MAX_COVERED, ...).optional()`, defaulting to absent. Exported constant `MAX_COVERED = 25`.

Cover type is optional, so an existing health row with no key still parses — the third global constraint. `coveredMembers` goes on `holdingBase` rather than the general-insurance variant so one actions module keeps serving all four categories; the restriction to health is enforced in Task 3, where the family and the category are both known.

- [ ] **Step 1: Write the failing test**

```ts
it('accepts a health policy with no cover type')            // existing rows stay valid
it('accepts the three cover types and rejects any other value')
it('rejects the same member listed twice in coveredMembers')  // Review Focus 1
it('rejects more than MAX_COVERED covered members')           // Review Focus 3
it('rejects a covered amount with three decimal places')      // amountRules reused
it('accepts coveredMembers being absent')
```

The duplicate check needs a `superRefine` on the array; assert the message names the repeat rather than relying on the database's unique constraint and its "That record already exists." mapping.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/validation/covered-members.test.ts`
Expected: FAIL — `cover_type` rejected by `.strict()`, `coveredMembers` stripped.

- [ ] **Step 3: Add the fields**

Add `cover_type` to `generalInsuranceDetails` and `coveredMembers` to `holdingBase`, with `MAX_COVERED` exported from `src/lib/validation/holdings.ts`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/validation/covered-members.test.ts`
Expected: PASS

- [ ] **Step 5: Run the whole validation suite for regressions**

Run: `npx vitest run tests/unit/validation`
Expected: PASS — `.strict()` means an added key could break a sibling test.

- [ ] **Step 6: Commit**

```bash
git add src/lib/validation/holdings.ts tests/unit/validation/covered-members.test.ts
git commit -m "feat: validate cover type and the covered-member list"
```

---

### Task 3: Write the covered set from the holding actions

**Files:**
- Modify: `src/app/(app)/families/[familyId]/holding-actions.ts`
- Modify: `tests/integration/holding-actions.test.ts`

**Interfaces:**
- Consumes: `replace_holding_covered_members` (Task 1), `coveredMembers` and `MAX_COVERED` (Task 2), the existing `memberBelongsToFamily` helper.
- Produces: no new exports. `createHolding` and `updateHolding` keep their signatures.

**Deliberately not one transaction with the holding write.** `updateHolding` carries the T9 optimistic-concurrency logic — the `openedDueDate` comparison and the conditional `.eq('next_due_date', …)` guard — and moving that into PL/pgSQL to gain a single transaction would risk the regression that logic exists to prevent. Instead the covered set is replaced by its own atomic call after the holding write succeeds. A failure there returns an error with the holding saved and the **previous covered set intact**, which is the loss the spec actually forbids. The spec's wording says holding and covered set "commit together"; this is a narrower guarantee, and it is called out in the handoff.

Rules to enforce, before the holding write so a rejection writes nothing:

- Non-health holdings may not supply a non-empty `coveredMembers` (health only).
- Every covered member must belong to this family and must not be newly removed — reuse `memberBelongsToFamily`.
- Under `multi_individual` and `floater`, when `memberId` is not null it must appear in `coveredMembers`.
- Switching to `individual` while `coveredMembers` holds more than the policyholder is refused with a `formError` asking the advisor to remove them first — no silent deletion.
- Under `floater`, every `amount` is dropped before writing (Review Focus 2).

- [ ] **Step 1: Write the failing test**

In `tests/integration/holding-actions.test.ts`:

```ts
it('saves a multi-individual policy with an amount for each person', async () => {
  // the ManipalCigna shape: three members, 500000 each, policyholder included
})
it('refuses coveredMembers on a life insurance holding')
it('refuses a covered member from another household')
it('refuses a multi-individual policy whose policyholder is not in the covered list')
it('refuses switching to individual while others are still covered')
it('drops per-person amounts when the cover type is floater')     // Review Focus 2
it('keeps the previous covered set when the replace call rejects a row')
it('leaves a holding with no coveredMembers untouched')            // every existing caller
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/integration/holding-actions.test.ts`
Expected: FAIL — covered rows never written.

- [ ] **Step 3: Implement the covered-set write**

Add one private helper to `holding-actions.ts` that validates the list and calls the function through `supabase.rpc`, and call it from both `createHolding` and `updateHolding` after their existing writes succeed and before `refreshSchedule`. Map an rpc error through `fromPostgrestError`.

The input is camelCase (`memberId`) and the function's `p_rows` JSON is snake_case (`member_id`); the helper translates. Getting this wrong fails silently — a JSON key the function does not read yields zero covered rows with no error.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/holding-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/families/[familyId]/holding-actions.ts" tests/integration/holding-actions.test.ts
git commit -m "feat: save the people a health policy covers"
```

---

### Task 4: Read the covered set with the holdings

**Files:**
- Create: `src/lib/queries/covered-members.ts`
- Modify: `src/lib/queries/families.ts:245-278`
- Modify: `tests/integration/queries-families.test.ts`

**Interfaces:**
- Consumes: the table from Task 1.
- Produces: `export interface CoveredMember { memberId: string; amount: number | null }` and `export async function listCoveredMembers(client: SupabaseClient<Database>, familyId: string): Promise<Map<string, CoveredMember[]>>` keyed by holding id, ordered by `position` ascending so display order is the insurer's schedule order. `Holding` in `families.ts` gains `coveredMembers: CoveredMember[]`, defaulting to `[]`.

A second round trip for the family workspace, not an embedded select: embedding would make the holdings query a join and change its row shape, and the workspace already issues separate calls for members and holdings.

- [ ] **Step 1: Write the failing test**

In `tests/integration/queries-families.test.ts`:

```ts
it('returns the covered people on a health holding, in insertion order')
it('returns an empty list for a holding with no covered people')
it('omits covered rows belonging to another family')
it('still returns covered people when the member has been soft-deleted')
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/integration/queries-families.test.ts`
Expected: FAIL — `coveredMembers` undefined.

- [ ] **Step 3: Implement `listCoveredMembers` and wire it into `listHoldings`**

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/queries-families.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/queries/covered-members.ts src/lib/queries/families.ts tests/integration/queries-families.test.ts
git commit -m "feat: read the people a health policy covers"
```

---

### Task 5: Prove the routing did not move

**Files:**
- Modify: `tests/integration/sweep.test.ts`
- Modify: `tests/integration/soft-delete.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3 and 4. No production code changes in this task.

This task exists because the spec's headline requirement is that **nothing changes**. `reminderRecipients` in `src/lib/domain/routing.ts` takes a single `member`, and `sweep.ts:146` passes the holding's member, so a covered person has no path into a recipient list. These tests are the gate that keeps it that way.

- [ ] **Step 1: Write the failing test**

In `tests/integration/sweep.test.ts`:

```ts
it('queues the advisor and the policyholder only, never a covered person', async () => {
  // self-managed health policy, three covered people, two of them consented
  // with mobiles; expect exactly two reminder_log rows — one advisor, one client
  // whose recipient_mobile is the policyholder's
})
it('queues advisor-only for a health policy with covered people and no policyholder')
```

In `tests/integration/soft-delete.test.ts`:

```ts
it('keeps a covered person who was removed, and still messages the advisor only')  // Review Focus 5
```

- [ ] **Step 2: Run the tests**

Run: `npx vitest run tests/integration/sweep.test.ts tests/integration/soft-delete.test.ts`
Expected: PASS on the first run. These assert existing behaviour against new data, so a failure here means Task 3 or 4 changed routing and must be fixed rather than the test adjusted.

- [ ] **Step 3: Verify the tests can fail**

Temporarily add a covered member's mobile to the recipients in `src/lib/domain/routing.ts`, confirm both sweep tests fail, then revert. A test that cannot fail proves nothing.

- [ ] **Step 4: Commit**

```bash
git add tests/integration/sweep.test.ts tests/integration/soft-delete.test.ts
git commit -m "test: pin reminder routing to the policyholder"
```

---

### Task 6: The holding form

**Files:**
- Create: `src/app/(app)/families/[familyId]/_components/CoveredMembers.tsx`
- Modify: `src/app/(app)/families/[familyId]/_components/GeneralInsuranceSection.tsx`
- Modify: `src/app/(app)/families/[familyId]/_components/holding-draft.ts`
- Create: `tests/unit/components/covered-members.test.tsx`

**Interfaces:**
- Consumes: `CoveredMember` (Task 4), `coveredMembers` on the input (Task 2), `Member` and `memberName` from the existing `MemberSelect` module.
- Produces: `export function CoveredMembers({ id, members, coverType, value, onChange, errors }: { id: string; members: Member[]; coverType: string; value: CoveredMember[]; onChange: (next: CoveredMember[]) => void; errors: Record<string, string> })`.

Behaviour: a checkbox or toggle list of the family's current members, plus a `MoneyInput` per selected person shown only when `coverType === 'multi_individual'`. Hidden entirely when `coverType === 'individual'`. Amounts are **kept in the draft** when the type changes to floater so switching back restores them — the control stops rendering them, it does not clear them. A removed member already covered still appears, labelled through `memberName`, and cannot be newly added — the same rule `MemberSelect` applies.

In `GeneralInsuranceSection`, a cover-type `<select>` appears in `renderEdit` only while `detail(draft, 'sub_category')` is `health`, defaulting to `individual` when the key is absent. `emptyDraft()` keeps `sub_category: 'health'` and adds no `cover_type`, so a new row matches an old one.

- [ ] **Step 1: Write the failing test**

```tsx
it('hides the covered list for individual cover')
it('shows a name per selected member and an amount each under multi-individual')
it('hides the amounts under floater but keeps them on switching back')
it('shows a removed member who is already covered, and offers no way to add one')
it('shows the cover type only for the health category')
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/components/covered-members.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `CoveredMembers` and wire it into the section**

Carry `coveredMembers` through `holding-draft.ts` alongside the existing fields, so `toHoldingDraft` and `emptyHoldingDraft` round-trip it.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/components/covered-members.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/families/[familyId]/_components/CoveredMembers.tsx" "src/app/(app)/families/[familyId]/_components/GeneralInsuranceSection.tsx" "src/app/(app)/families/[familyId]/_components/holding-draft.ts" tests/unit/components/covered-members.test.tsx
git commit -m "feat: choose who a health policy covers, and for how much"
```

---

### Task 7: The workspace row

**Files:**
- Modify: `src/app/(app)/families/[familyId]/_components/GeneralInsuranceSection.tsx`
- Modify: `tests/unit/components/covered-members.test.tsx`

**Interfaces:**
- Consumes: `Holding.coveredMembers` (Task 4), `formatINR` from `src/lib/domain/money`.
- Produces: no new exports.

The section is already at seven columns inside `max-w-[980px]` and cannot take an eighth, so covered people join the existing second line under the policy name, after the category and insured asset. The Coverage cell shows the sum of the covered amounts when cover type is `multi_individual`, and `row.principalAmount` otherwise.

- [ ] **Step 1: Write the failing test**

```tsx
it('names the covered people under the policy name')
it('totals the per-person amounts in the Coverage column for multi-individual')
it('shows an em dash, not zero, when multi-individual has no amounts')  // Review Focus 4
it('shows the holding’s own coverage for floater and individual')
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/components/covered-members.test.tsx`
Expected: FAIL on the four new cases.

- [ ] **Step 3: Implement the read-mode changes**

Sum with a helper that returns `null` when every amount is null, so `formatINR` renders the em dash it already renders for a null.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/components/covered-members.test.tsx`
Expected: PASS

- [ ] **Step 5: Full verification**

Run: `npx tsc --noEmit && npx eslint . && npm test`
Expected: all pass. Record the test count.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/families/[familyId]/_components/GeneralInsuranceSection.tsx" tests/unit/components/covered-members.test.tsx
git commit -m "feat: show who a health policy covers on the family page"
```

---

### Task 8: Ship it

**Files:**
- Modify: `docs/follow-ups.md`
- Modify: `docs/advisor-feedback.md`

- [ ] **Step 1: Record the deferred renewals filter**

Add a follow-up entry: filtering renewals by a member matches policies where they are the member, not ones they are only covered by, with the PostgREST reasoning from the spec and the trigger for revisiting it.

- [ ] **Step 2: Mark the feedback item done**

In `docs/advisor-feedback.md`, mark the multi-select and health cover-type items as built, leaving the rest of the list alone.

- [ ] **Step 3: Commit the docs**

```bash
git add docs/follow-ups.md docs/advisor-feedback.md
git commit -m "docs: record the deferred renewals filter"
```

- [ ] **Step 4: Apply the migration to the hosted database — before the merge**

Run: `npx supabase migration list --linked`, confirm the new migration is the only one pending, then `npx supabase db push`, then `npx supabase migration list --linked` again to confirm nothing is left pending.

The migration goes first because merging to `main` deploys and a Vercel deploy does not run migrations: code ahead of its schema means `listCoveredMembers` throws on a missing relation, so every family workspace page 500s — not just the health ones — and every health save writes the holding, fails the RPC and invites a duplicate on retry. Migrating first is safe in the other direction: the migration only adds a table and a function, so the running code neither reads nor writes any of it. On 2026-10-31 this gap, taken in the wrong order, put the live app briefly ahead of its schema.

- [ ] **Step 5: Merge and deploy**

```bash
git checkout main && git merge --no-ff develop && git push origin main
```

- [ ] **Step 6: Confirm production**

Check that `/login` still serves and that the family workspace loads a health policy with covered people.

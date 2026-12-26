# Health cover members — several people on one policy

Status: awaiting approval
Date: 2026-11-02
Builds on: decisions D2 (soft delete) and D3 (consent history), Milestone 3 (reminder engine)
From: the advisor's review feedback — "multi select for family members" and
"in GI floater, multi individual, individual for health category only"
(`docs/advisor-feedback.md`)

## Purpose

A health policy usually covers a household, and the app cannot say so. Every
holding names at most one person through `holdings.member_id`, so a policy
covering three people has to be recorded as if it covered one.

The advisor supplied a real example: a ManipalCigna ProHealth Prime policy whose
schedule lists three insured people — the proposer, his wife and his son — each
with **their own sum insured** of ₹5,00,000. The insurer's own schedule is a
table of people with a relationship, a date of birth and an amount each. That is
the shape this milestone gives the app.

The distinction the advisor drew:

- **Floater** — one sum insured shared across everyone on the policy.
- **Multi-individual** — each person has their own amount, which may or may not
  be the same figure as the others'.
- **Individual** — one person.

## Scope

**In scope**

- A cover type on health policies: individual, multi-individual or floater.
- Naming several covered people on a health policy, with an amount each under
  multi-individual.
- A policyholder, which is what decides who receives a reminder.
- The ripples: reminder routing and soft delete.

**Out of scope**

- **Every other category keeps exactly one member.** The advisor was asked
  directly whether life, vehicle, mutual funds or deposits needed several people
  and said "just health for now, keep others single". Life policies with a second
  life assured and jointly-held folios are the plausible future cases; nothing is
  built for them now, but the join table below does not prevent them.
- **Widening the renewals member filter to match covered people.** This was in
  the first draft and has been cut — see "The renewals filter, and why it is not
  here" below. It becomes its own change.
- The rest of the insurer's schedule: ABHA number, customer ID, occupation,
  deductible, cumulative bonus, nominee and caregiver blocks. The advisor asked
  for amounts per person, not a copy of the policy document.
- The other items in `docs/advisor-feedback.md` — extra relations, date of birth
  and address, the per-category field changes, demat accounts, external links.
  Date of birth is **adjacent but separate**: the insurer's schedule carries it
  next to each insured person, and it is wanted, but it belongs to the
  family-member record rather than to this table.

## Anti-goals

What would make this a failure even if it worked:

- **A client is messaged who should not be.** Reminders must reach the advisor
  and the policyholder only — never every covered person. A covered spouse or
  child is recorded for the advisor's picture of the family, not as someone to
  contact. Getting this wrong means messaging people who never consented, which
  is a DPDP problem and a WhatsApp problem, not a bug.
- **An existing policy changes who it messages.** Production is live. Nothing
  about the reminders already going out may shift as a consequence of this
  change. This anti-goal is what settled the policyholder question below, and it
  outranks the tidiness of the data model.
- **An existing policy stops being saveable.** No new field may be required on a
  shape that already exists in the database, or the advisor's next edit of an
  old policy fails on a field he never saw.
- **The advisor has to think about the data model.** He thinks in "who is on this
  policy and for how much", which is what the form should ask.

## Decisions taken

### The policyholder is its own field, and stays optional

Two shapes were drawn as mockups. The one chosen keeps the existing single member
field, relabelled as the policyholder and marked as the recipient of reminders,
with a separate "also covered" multi-select beside it. The rejected alternative
was a single table of people with a radio button marking which one was the
policyholder: there, who gets messaged depends on a control inside a table that
can be left on the wrong row.

**It is not made required.** A null `member_id` is a supported, documented state
today — `MemberSelect` renders it as "Whole family", and both the schema comment
and the component name the health floater as the reason it exists. The sweep and
`recheck` treat a null member as advisor-only. Making the field required would
mean that the first time the advisor fills it in on an existing floater, that
policy would begin messaging a client where it had messaged only him — the second
anti-goal, triggered by this change itself. "Whole family" therefore remains
valid on health.

The cost is accepted deliberately: a floater can be saved with nobody to remind,
so the named field is a prompt rather than a guarantee. The guarantee lives in
the routing code, which sends to a client only when there is a policyholder with
consent and a number.

### Every insured person has a row, including the policyholder

The first draft said the policyholder was *not* duplicated into the covered
table, and also that multi-individual had no single figure for
`principal_amount`. Both cannot hold: the ManipalCigna example gives the proposer
his own ₹5,00,000, and under those two rules it had nowhere to live.

Resolved: **the join table holds a row for every insured person, the policyholder
included**, and `holdings.member_id` identifies which of those people is the
policyholder. The rejected alternative was to put the policyholder's share in
`principal_amount`, which would have made that column mean "the whole cover" on a
floater and "one person's share" on a multi-individual — a column whose meaning
depends on a sibling field.

The validation rule therefore inverts from the first draft: under multi-individual
and floater the policyholder **must** appear in the covered list, not mustn't.

### Cover type is optional, and its absence means individual

No existing health row carries a cover type, and `generalInsuranceDetails` is
`.strict()`. Making it required would break the next save of every existing
health policy — the third anti-goal. It is optional, and absent reads as
individual.

**No backfill.** Seeding it from the existing free-text `policy_type` (some rows
read "Floater") was considered and rejected: it means guessing at live data from
free text. The accepted cost is that a policy which is really a floater reads as
individual until the advisor edits it.

### Amounts

- **Multi-individual** — every insured person's amount lives on their join row,
  the policyholder's included. `principal_amount` is not written.
- **Floater** — the shared sum stays in `holdings.principal_amount`, where a
  health policy's coverage amount lives today. A floater writes no per-person
  amounts, but does have covered people.
- **Individual** — one person, amount in `principal_amount` as now.

### Builder's calls, made here rather than left open

Settled rather than asked, because each follows a pattern the app has already
set. A reviewer should check these, not assume they were requested.

- **A covered person who is removed from the family keeps their row**, shown as
  "Name (removed)" exactly as a removed member's holdings are shown today (D2),
  with their amount still displayed. Removal has no routing consequence here,
  because a covered person who is not the policyholder is never a recipient.
- **Removing someone from the covered list deletes their join row outright.** It
  is a correction to a record, not the erasure of a person, and the family member
  itself is untouched.
- **The covered control appears for floater and multi-individual, and is hidden
  for individual.** An empty covered list is valid in both — a new row has to
  start valid rather than failing on a field the advisor has not reached yet.
- **A covered person's amount is optional** under multi-individual. A health
  policy can therefore end up with no coverage figure anywhere, exactly as it can
  today with a null `principal_amount`.
- **Switching cover type keeps the rows and the amounts.** Moving to floater
  stops *showing* per-person amounts rather than deleting them, so switching back
  restores what was typed. Moving to **individual** while several people are
  covered is refused with a message asking the advisor to remove them first — no
  silent deletion of rows he entered.
- **The Coverage column shows a computed total** for a multi-individual policy,
  not a dash. This is a query-shape change, not a formatting one: the family
  workspace is one round trip today, and the covered rows now have to be loaded
  with the holdings.
- **Covered people display in insertion order**, which is the order the insurer's
  schedule lists them, not alphabetically.
- **The family page's per-member holding count is unchanged** — it counts
  policies where the person is the member, and does not start counting policies
  they are merely covered by. Changing a number already on screen is a separate
  decision.

## Data model

A join table between holdings and family members:

- holding reference, member reference, an optional amount, timestamps.
- Unique on (holding, member), so the same person cannot be added twice.
- RLS matching every other table: admin-only, through `is_admin()`.
- Cover type belongs in the health branch of the `general_insurance` details
  JSON, validated by Zod at the server boundary like every other detail field,
  and optional as decided above.

**A function comes with it.** `createHolding` and `updateHolding` are plain
PostgREST calls with no transaction, so writing the holding and then replacing
its covered rows can half-fail — and on an update, where replacing the set means
deleting then inserting, a half-failure loses rows the advisor entered. The write
goes through one database function so the holding and its covered set commit
together. The migration is still additive — a new table and a new function,
touching no existing table — so it can be applied to the live database ahead of
the code, and existing rows need no backfill.

**Left to the builder:** the table, column and function names, whether the amount
column reuses the `numeric(14, 2)` convention (it should), and the function's
exact signature.

## The renewals filter, and why it is not here

The first draft widened the renewals member filter to match covered people as
well as policyholders, as a builder's call. It cannot be done as a widened query:
PostgREST's `.or()` is top-level only, a filter on an embedded resource is an
inner join and therefore an AND, and `listRenewals` must keep its exact count and
its `(due_date, id)` ordering — which rules out merging two queries in memory.
The real options are a view, an RPC, or a denormalised column, each needing its
own RLS reasoning.

That is a larger change than the filter deserves inside this milestone, so it is
cut. Filtering by a person continues to match policies where they are the member.
Worth recording as a follow-up in `docs/follow-ups.md` once this ships.

## Validation

- The policyholder stays nullable, on health as everywhere else.
- Under multi-individual and floater, the policyholder — when there is one — must
  also be in the covered list.
- Covered people must belong to the same family as the holding. This is the
  constraint that **T8** in `docs/follow-ups.md` records as missing for
  `holdings.member_id`, and the new table must not repeat the omission.
- Under multi-individual, each amount follows the existing rules in
  `src/lib/validation/fields.ts` — bounded to what `numeric(14, 2)` holds, two
  decimal places.
- A removed member cannot be newly added as covered, matching the existing rule
  for assigning a removed member to a holding.

## Reminder routing

`src/lib/whatsapp/recheck.ts` resolves each queued reminder against current data
immediately before sending, and `src/lib/reminders/sweep.ts` queues them. Neither
should change behaviour: both already work from `holdings.member_id`, which is
now explicitly the policyholder.

**This is the highest-risk part of the change.** The requirement is that a covered
person is never a recipient. The test that matters is a health policy with three
covered people where two have consent and mobile numbers: exactly two messages
are queued — advisor and policyholder — and the other two covered people receive
nothing.

A second test guards the anti-goal directly: an existing health policy with a
null member and covered people added still queues advisor-only, exactly as it did
before this change.

## Screens

- **Holding form, health only** — cover type, then the policyholder field marked
  as the recipient of reminders, then "also covered", then the per-person amount
  table under multi-individual. A floater shows the single shared sum instead.
  No inline creation of a family member: the advisor was asked, and chose to add
  the member first and come back.
- **Family workspace** — the covered people appear under the policy name. The
  general insurance section is already at seven columns inside `max-w-[980px]`
  and cannot take an eighth, so covered people belong on a second line, where the
  insured asset was moved for the same reason.
- **Renewals** — unchanged.

The insured-asset field is being removed from health in a separate feedback item.
This design does not depend on that, and the two should not be entangled.

## Testing

- The two routing tests above, which are the reason the design looks the way it
  does.
- A multi-individual policy's amounts survive a round trip through the form,
  including the policyholder's own amount — the ManipalCigna policy, entered.
- Switching multi-individual to floater and back preserves the per-person
  amounts; switching to individual with several covered people is refused.
- A covered member who is soft-deleted still appears, marked removed, and still
  receives nothing.
- The same-family constraint rejects a member from another household.
- An existing health holding with no cover type still saves unchanged.
- The write function commits the holding and its covered set together: a failure
  in the covered rows leaves the holding's previous covered set intact.

## Notes for the plan

- The migration must be applied to the hosted database with `npx supabase db push`
  as part of shipping this. A Vercel deploy does not run migrations, and on
  2026-10-31 that gap put the live app briefly ahead of its schema.
- Work collects on `develop`; merging to `main` deploys.

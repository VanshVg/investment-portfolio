# Advisor review feedback

From the advisor's walkthrough of the app. Recorded as given, with what each
item implies for the schema or the UI. Items marked built are noted in place;
the rest are not built yet.

Three of these answer questions the importer was blocked on — see
`docs/importer-questions.md`.

## People and households

**More relations; date of birth, age, address.** *Built.*
Siblings, grandparents, grandchildren and in-laws are now relations. The date of
birth is on the member and the address on the household. Age is derived
from the date of birth, not stored, or it is wrong within a year. Both the life
and general sheets carry an address, and the general sheet carries a date of
birth, so this also unblocks importing columns that currently have nowhere to go.

**Multi-select for family members.** *Built, for health general insurance only.*
Today `holdings.member_id` is a single nullable reference. He wants a holding to
cover several people. This is the largest change in the list: it needs a join
table, and it ripples into who a reminder is sent to, the soft-delete rules for a
removed member, and the renewals listing's member filter.
Built as a join table (`holding_covered_members`) on health policies. The advisor was
asked whether life, mutual funds or fixed income needed several people and said
to keep those single for now; the join table does not prevent extending it later.
The renewals member filter still matches the policyholder only — see T15 in
`docs/follow-ups.md`.

## Life insurance

**Premium paying term and policy term, separately.** *Built.*
`lifeInsuranceDetails` had one `term_years`, which now holds the policy term;
`premium_paying_term_years` holds the other and cannot exceed it. He distinguishes the two, which is
exactly the ambiguity that made 517 rows of the import unreadable — and it means
the sheet's single term column is one of the two, still to be confirmed which.

**Frequency dropdown: yearly, half-yearly, quarterly, monthly, single premium.** *Built, for life and general insurance.*
The `due_frequency` enum already holds these five. This is a UI label change, and
it confirms single premium is a first-class choice rather than an absence.

## General insurance

**Health only: individual, multi-individual, or floater** *(built)* — with a table showing
the amount per person. A floater shares one sum assured across several people; a
multi-individual gives each person their own amount, which may or may not match.
This needs the member multi-select above plus a per-member amount, so the two
items have to be built together.
Built together: the cover type and a per-person amount table on health policies.

**Remove insured asset from health.** *Built.*
`generalInsuranceDetails.insured_asset` was required for every sub-category and
is now required only for vehicle and other. The old rule is also what blocked importing the 53 health rows that have
no asset to name.

## Mutual funds

*Built, except the client link:* the note may mean remove rather than add, and
the app has no such field, so it waits for the advisor. The one-off type is
**Lumpsum**. A SIP's invested amount is the figure entered plus an instalment for
each SIP date since, worked out on reading (`investedToDate`), not by a job.

- Rename **Next SIP** to **SIP date**.
- **Remove current value.**
- Add a **client link**.
- Add a **type**: one for a SIP, one for a single purchase (name not yet chosen).
- For the single-purchase type, **drop the date** and rename *monthly SIP* to
  **amount**.

`mutualFundDetails` has no type field, and `principal_amount` is what current
value maps to today.

**Decided: current value becomes invested amount.** Removing the figure outright
would strand the goal-gap. `computeGoalGap` in `src/lib/domain/goal-gap.ts` takes
the combined current value as its starting corpus; it is written and unit-tested
but **not yet called from any page**, so the goal-gap panel the brief asks for is
still unbuilt. Dropping the figure now would leave that calculation with no input
to read, and a panel solving every family's required SIP from a zero corpus
overstates the shortfall. Invested amount is stable to type, needs no market
feed, and keeps the projection meaningful — at the cost of compounding cost basis
rather than market value, which is the trade for not maintaining a daily figure.

No existing-rows decision is needed: no real client data has been entered yet, so
this is a rename, not a migration.

Invested amount should also **keep itself up to date** rather than being retyped
each month — see the design doc for how.

## Fixed income

*Built.* Cumulative deposits compound quarterly, and the calculated amount
cannot be typed over. Reminders follow the maturity date only, not payouts.

- **Calculate the maturity amount** rather than asking for it. `maturity_amount`
  is currently entered by hand and feeds the renewals "amount due" under decision
  D4, so that decision needs revisiting.
- Add a **payout frequency** dropdown: cumulative or payout.
- **Adjust the frequency options based on that choice** — a cumulative deposit
  pays only at maturity, so it has no payout frequency to offer.

## New: demat accounts

*Built.*

Company name (required), family member (required), BO ID. Not one of the four
existing categories.

**Decided: a fifth category.** A demat account carries no amount and no due date,
so it sits outside the renewals machinery entirely. Filing it as a fixed-income
sub-type would need no migration, but it would inherit that section's maturity
amount, interest rate and payout frequency — none of which apply — and would land
demat rows in a section built around deposits that mature. The cost is a migration
that extends `holding_category` and one new section component.

## Also raised

**External links to blogs and YouTube** *(built: the Learn page, whose links the
advisor keeps himself)* explaining the different policy types, so
a client can read up on what they hold. Needs a decision on where these live —
per category, per holding, or one reference page.

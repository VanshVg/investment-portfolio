// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { GeneralInsuranceSection } from '@/app/(app)/families/[familyId]/_components/GeneralInsuranceSection'
import { fromZodError } from '@/lib/actions/result'
import { holdingInput } from '@/lib/validation/holdings'
import type { Holding, Member } from '@/lib/queries/families'

/**
 * The covered-member list is exercised through the section that owns it,
 * rather than by rendering the control with a hand-built draft: the facts
 * worth pinning down — that the amounts survive a switch to floater, that the
 * list reaches the saved payload, that a rejection is visible — are all facts
 * about the control plus the draft it is wired into.
 */

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const PRIYA = uuid(1)
const RAHUL = uuid(2)
const NILESH = uuid(3)
const DEEPA = uuid(4)

function makeMember(id: string, name: string, removed = false): Member {
  return {
    id,
    familyId: 'f1',
    name,
    relation: 'self',
    mobile: null,
    whatsappConsent: false,
    whatsappConsentAt: null,
    dateOfBirth: null,
    removed,
  }
}

const members: Member[] = [
  makeMember(PRIYA, 'Priya'),
  makeMember(RAHUL, 'Rahul'),
  makeMember(NILESH, 'Nilesh', true),
  makeMember(DEEPA, 'Deepa', true),
]

const ok = async () => ({ ok: true as const, id: 'h1' })

function healthHolding(overrides: Partial<Holding> = {}): Holding {
  return {
    id: 'h1',
    familyId: 'f1',
    memberId: PRIYA,
    category: 'general_insurance',
    managedBy: 'self',
    label: 'Star Family Health',
    institution: 'Star Health',
    principalAmount: 1500000,
    periodicAmount: 24000,
    anchorDueDate: '2026-08-04',
    nextDueDate: '2027-08-04',
    dueFrequency: 'annual',
    remindersEnabled: true,
    details: {
      sub_category: 'health',
      insured_asset: 'Family',
      policy_type: 'Individual sums',
      cover_type: 'multi_individual',
    },
    coveredMembers: [
      { memberId: PRIYA, amount: 500000 },
      { memberId: NILESH, amount: 500000 },
    ],
    ...overrides,
  } as Holding
}

function renderSection(
  props: {
    holdings?: Holding[]
    createHolding?: (familyId: string, input: unknown) => Promise<{ ok: boolean }>
  } = {},
) {
  render(
    <GeneralInsuranceSection
      familyId="f1"
      members={members}
      holdings={props.holdings ?? []}
      createHolding={(props.createHolding ?? ok) as never}
      updateHolding={ok}
      deleteHolding={ok}
    />,
  )
}

function openNewPolicy() {
  fireEvent.click(screen.getByRole('button', { name: '+ Add policy' }))
}

function chooseCoverType(value: string) {
  fireEvent.change(screen.getByLabelText('Cover type'), { target: { value } })
}

describe('CoveredMembers', () => {
  it('hides the covered list for individual cover', () => {
    renderSection()
    openNewPolicy()

    // A new health row carries no cover_type at all, which means individual.
    expect(screen.getByLabelText('Cover type')).toHaveValue('individual')
    expect(screen.queryByText('Covered members')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Priya')).not.toBeInTheDocument()
  })

  it('shows a name per selected member and an amount each under multi-individual', () => {
    renderSection()
    openNewPolicy()
    chooseCoverType('multi_individual')

    expect(screen.getByText('Covered members')).toBeInTheDocument()
    // Everyone is offered; only the people actually ticked get a sum insured.
    expect(screen.getByLabelText('Priya')).not.toBeChecked()
    expect(screen.getByLabelText('Rahul')).not.toBeChecked()
    expect(screen.queryByLabelText('Sum insured for Priya')).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.click(screen.getByLabelText('Rahul'))

    expect(screen.getByLabelText('Sum insured for Priya')).toBeInTheDocument()
    expect(screen.getByLabelText('Sum insured for Rahul')).toBeInTheDocument()
  })

  it('heads the amounts once instead of repeating a label over every box', () => {
    renderSection()
    openNewPolicy()
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.click(screen.getByLabelText('Rahul'))

    const group = screen.getByRole('group', { name: 'Covered members' })
    expect(within(group).getAllByText('Sum insured')).toHaveLength(1)
    // Still there for a screen reader, which cannot see the column heading.
    expect(within(group).getByText('Sum insured for Priya')).toHaveClass('sr-only')
    expect(within(group).getAllByText('Self')).toHaveLength(2)
  })

  it('counts the people ticked and totals their sums while they are typed', () => {
    renderSection()
    openNewPolicy()
    chooseCoverType('multi_individual')
    const group = screen.getByRole('group', { name: 'Covered members' })
    expect(group).toHaveTextContent('Nobody selected yet')

    fireEvent.click(screen.getByLabelText('Priya'))
    expect(group).toHaveTextContent('1 person covered')
    fireEvent.click(screen.getByLabelText('Rahul'))
    fireEvent.change(screen.getByLabelText('Sum insured for Priya'), { target: { value: '500000' } })
    fireEvent.change(screen.getByLabelText('Sum insured for Rahul'), { target: { value: '300000' } })
    expect(group).toHaveTextContent('2 people covered')
    expect(group).toHaveTextContent('Total ₹8,00,000')

    // One shared sum has nothing to add up.
    chooseCoverType('floater')
    expect(group).toHaveTextContent('2 people covered')
    expect(group).not.toHaveTextContent('Total')
    expect(within(group).queryByText('Sum insured')).not.toBeInTheDocument()
  })

  it('hides the amounts under floater but keeps them on switching back', () => {
    renderSection()
    openNewPolicy()
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.change(screen.getByLabelText('Sum insured for Priya'), { target: { value: '500000' } })

    chooseCoverType('floater')
    // A floater has one shared sum, so there is no per-person figure to show —
    // but the person is still covered.
    expect(screen.getByLabelText('Priya')).toBeChecked()
    expect(screen.queryByLabelText('Sum insured for Priya')).not.toBeInTheDocument()

    chooseCoverType('multi_individual')
    expect(screen.getByLabelText('Sum insured for Priya')).toHaveValue(500000)
  })

  it('sends the ticked members and their sums with the saved policy', async () => {
    const createHolding = vi.fn(ok)
    renderSection({ createHolding })
    openNewPolicy()
    fireEvent.change(screen.getByLabelText('Policy name'), { target: { value: 'Star Family Health' } })
    fireEvent.change(screen.getByLabelText('Policy type'), { target: { value: 'Individual sums' } })
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.change(screen.getByLabelText('Sum insured for Priya'), { target: { value: '500000' } })
    fireEvent.click(screen.getByLabelText('Rahul'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createHolding).toHaveBeenCalled())
    const input = (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect(input.coveredMembers).toEqual([
      { memberId: PRIYA, amount: 500000 },
      { memberId: RAHUL, amount: null },
    ])
    expect((input.details as Record<string, unknown>).cover_type).toBe('multi_individual')
  })

  it('unticking a member drops them from the saved list', async () => {
    const createHolding = vi.fn(ok)
    renderSection({ createHolding })
    openNewPolicy()
    fireEvent.change(screen.getByLabelText('Policy name'), { target: { value: 'Star Family Health' } })
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.click(screen.getByLabelText('Rahul'))
    fireEvent.click(screen.getByLabelText('Rahul'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createHolding).toHaveBeenCalled())
    const input = (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect(input.coveredMembers).toEqual([{ memberId: PRIYA, amount: null }])
  })

  it('shows a removed member who is already covered, and offers no way to add one', () => {
    renderSection({ holdings: [healthHolding()] })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Star Family Health' }))

    // Nilesh has left the family but the policy still covers him: the row says
    // so, and he stays ticked and tickable so saving cannot quietly drop him.
    const nilesh = screen.getByLabelText('Nilesh (removed)')
    expect(nilesh).toBeChecked()
    expect(nilesh).not.toBeDisabled()
    expect(screen.getByLabelText('Sum insured for Nilesh (removed)')).toHaveValue(500000)
    // Deepa has also left, but was never covered — she cannot be added now.
    expect(screen.queryByLabelText('Deepa (removed)')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Priya')).toBeChecked()
  })

  it('hides the single Coverage box under multi-individual cover', () => {
    // Under multi-individual the cover lives entirely on the per-person rows
    // and principal_amount is not written, so the read view ignores it. Left
    // on screen, the habitual Coverage box takes a figure that is stored and
    // then never shown anywhere.
    renderSection()
    openNewPolicy()
    expect(screen.getByLabelText('Coverage')).toBeInTheDocument()

    chooseCoverType('multi_individual')
    expect(screen.queryByLabelText('Coverage')).not.toBeInTheDocument()

    chooseCoverType('floater')
    expect(screen.getByLabelText('Coverage')).toBeInTheDocument()
  })

  it('shows the cover type only for the health category', () => {
    renderSection()
    openNewPolicy()
    expect(screen.getByLabelText('Category')).toHaveValue('health')
    expect(screen.getByLabelText('Cover type')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'vehicle' } })
    expect(screen.queryByLabelText('Cover type')).not.toBeInTheDocument()
  })

  it('saves a policy that is no longer health with nobody covered and no cover type', async () => {
    const createHolding = vi.fn(ok)
    renderSection({ createHolding })
    openNewPolicy()
    fireEvent.change(screen.getByLabelText('Policy name'), { target: { value: 'GJ-01-AB-1234' } })
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.change(screen.getByLabelText('Sum insured for Priya'), { target: { value: '500000' } })

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'vehicle' } })
    // A vehicle policy insures one vehicle, so neither control applies to it.
    expect(screen.queryByText('Covered members')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Cover type')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    // The save goes through as it stands: the advisor is not left with a
    // refusal about a list the form no longer offers them any way to empty.
    await waitFor(() => expect(createHolding).toHaveBeenCalled())
    const input = (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect(input.coveredMembers).toEqual([])
    expect(input.details).toEqual({ sub_category: 'vehicle' })
  })

  it('restores the covered people on switching back to health in the same form', () => {
    renderSection()
    openNewPolicy()
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.change(screen.getByLabelText('Sum insured for Priya'), { target: { value: '500000' } })

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'vehicle' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health' } })

    // Hidden, not cleared — the same split as the amounts across a floater.
    expect(screen.getByLabelText('Cover type')).toHaveValue('multi_individual')
    expect(screen.getByLabelText('Priya')).toBeChecked()
    expect(screen.getByLabelText('Sum insured for Priya')).toHaveValue(500000)
  })
})

describe("the covered list's error slot", () => {
  /**
   * The slot has to match the key the advisor's error actually arrives under.
   * `fromZodError` keys by the full dotted path, so the list's own rules land
   * on `coveredMembers` while a per-person rule lands on
   * `coveredMembers.<index>.<field>` — asserted here against the real schema
   * rather than assumed.
   */
  it('is keyed the way fromZodError keys the real rejections', () => {
    const result = holdingInput.safeParse({
      memberId: PRIYA,
      managedBy: 'self',
      label: 'Star Family Health',
      institution: 'Star Health',
      principalAmount: 1500000,
      periodicAmount: 24000,
      nextDueDate: '2027-08-04',
      dueFrequency: 'annual',
      remindersEnabled: true,
      category: 'general_insurance',
      details: { sub_category: 'health', insured_asset: 'Family', policy_type: 'Individual sums' },
      coveredMembers: [
        { memberId: PRIYA, amount: 500000 },
        { memberId: PRIYA, amount: 500000 },
      ],
    })
    const mapped = fromZodError(result.error!) as { fieldErrors?: Record<string, string> }
    expect(Object.keys(mapped.fieldErrors ?? {})).toEqual(['coveredMembers.1.memberId'])
  })

  it('shows a per-person rejection under the list, associated with it', async () => {
    const fieldErrors = { 'coveredMembers.0.amount': 'Use at most two decimal places.' }
    renderSection({ createHolding: async () => ({ ok: false as const, fieldErrors }) })
    openNewPolicy()
    chooseCoverType('multi_individual')
    fireEvent.click(screen.getByLabelText('Priya'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const message = await screen.findByText('Use at most two decimal places.')
    const group = screen.getByRole('group')
    expect(group).toHaveAttribute('aria-describedby', message.id)
  })

  it('shows a rejection even when the list itself is hidden', async () => {
    // Switching to individual cover hides the list but keeps what was typed,
    // so a stale per-person amount can still be rejected after the switch. A
    // rejection with nowhere to render is one the advisor never sees at all.
    const fieldErrors = { 'coveredMembers.0.amount': 'Use at most two decimal places.' }
    renderSection({ createHolding: async () => ({ ok: false as const, fieldErrors }) })
    openNewPolicy()
    expect(screen.getByLabelText('Cover type')).toHaveValue('individual')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByText('Use at most two decimal places.')).toBeInTheDocument(),
    )
  })
})

describe('Workspace row', () => {
  const trio = [
    { memberId: PRIYA, amount: 500000 },
    { memberId: RAHUL, amount: 500000 },
    { memberId: NILESH, amount: 500000 },
  ]
  const coverageOf = (label: string) =>
    screen.getByText(label).closest('tr')!.querySelectorAll('td')[2]

  const coveredRows = (label: string) =>
    within(screen.getByRole('table', { name: `People covered by ${label}` }))
      .getAllByRole('row')
      .map((row) => Array.from(row.children, (cell) => cell.textContent))

  it('lists each covered person with their own sum under the policy', () => {
    renderSection({
      holdings: [
        healthHolding({
          coveredMembers: [
            { memberId: PRIYA, amount: 500000 },
            { memberId: RAHUL, amount: 300000 },
            { memberId: NILESH, amount: null },
          ],
        }),
      ],
    })
    expect(coveredRows('Star Family Health')).toEqual([
      ['Name', 'Relation', 'Age', 'Sum insured'],
      ['Priya', 'Self', 'Not added', '₹5,00,000'],
      ['Rahul', 'Self', 'Not added', '₹3,00,000'],
      ['Nilesh (removed)', 'Self', 'Not added', 'Not added'],
    ])
  })

  it('shows a floater’s one sum against everyone who shares it', () => {
    renderSection({
      holdings: [
        healthHolding({
          principalAmount: 1000000,
          details: { sub_category: 'health', cover_type: 'floater' },
          coveredMembers: [
            { memberId: PRIYA, amount: null },
            { memberId: RAHUL, amount: null },
          ],
        }),
      ],
    })
    expect(coveredRows('Star Family Health')).toEqual([
      ['Name', 'Relation', 'Age', 'Sum insured'],
      ['Priya', 'Self', 'Not added', '₹10,00,000 shared'],
      ['Rahul', 'Self', 'Not added'],
    ])
  })

  it('totals the per-person amounts in the Coverage column for multi-individual', () => {
    renderSection({ holdings: [healthHolding({ principalAmount: 999000, coveredMembers: trio })] })
    expect(coverageOf('Star Family Health')).toHaveTextContent('₹15,00,000')
  })

  it('says so, rather than showing zero, when multi-individual has no amounts', () => {
    renderSection({
      holdings: [
        healthHolding({
          principalAmount: 1500000,
          coveredMembers: [
            { memberId: PRIYA, amount: null },
            { memberId: RAHUL, amount: null },
          ],
        }),
      ],
    })
    const coverage = coverageOf('Star Family Health')
    expect(coverage).toHaveTextContent('Not added')
    expect(coverage).not.toHaveTextContent('0')
  })

  it('totals the amounts that exist when only some are filled in', () => {
    renderSection({
      holdings: [
        healthHolding({
          principalAmount: 999000,
          coveredMembers: [
            { memberId: PRIYA, amount: 500000 },
            { memberId: RAHUL, amount: null },
            { memberId: NILESH, amount: 250000 },
          ],
        }),
      ],
    })
    expect(coverageOf('Star Family Health')).toHaveTextContent('₹7,50,000')
  })

  it('names nobody and totals nothing on a row that is no longer health', () => {
    // Belt and braces for the save that clears the rows: a row whose category
    // has left health must not print people it no longer covers, and must
    // show its own Coverage figure rather than a covered total.
    renderSection({
      holdings: [
        healthHolding({
          label: 'GJ-01-AB-1234',
          principalAmount: 400000,
          details: { sub_category: 'vehicle', insured_asset: 'GJ-01-AB-1234' },
          coveredMembers: trio,
        }),
      ],
    })
    const policy = screen.getByText('GJ-01-AB-1234').closest('td')!
    expect(policy).toHaveTextContent('Vehicle')
    expect(policy).not.toHaveTextContent('Priya')
    expect(screen.queryByRole('table', { name: /People covered/ })).not.toBeInTheDocument()
    expect(coverageOf('GJ-01-AB-1234')).toHaveTextContent('₹4,00,000')
  })

  it('does not name the covered person again under individual cover', () => {
    // One covered row is accepted under individual cover, but the form never
    // shows it — and the Member column already names that person, so printing
    // them beside the policy name says the same thing twice.
    renderSection({
      holdings: [
        healthHolding({
          label: 'Solo plan',
          details: { sub_category: 'health', cover_type: 'individual' },
          coveredMembers: [{ memberId: PRIYA, amount: 500000 }],
        }),
      ],
    })
    expect(screen.getByText('Solo plan').closest('td')!).not.toHaveTextContent('Priya')
    expect(screen.queryByRole('table', { name: /People covered/ })).not.toBeInTheDocument()
  })

  it('shows the holding’s own coverage for floater and individual', () => {
    renderSection({
      holdings: [
        healthHolding({
          id: 'a',
          label: 'Floater plan',
          principalAmount: 700000,
          details: { sub_category: 'health', cover_type: 'floater' },
          coveredMembers: [{ memberId: PRIYA, amount: 100000 }],
        }),
        healthHolding({
          id: 'b',
          label: 'Solo plan',
          principalAmount: 300000,
          details: { sub_category: 'health' },
          coveredMembers: [],
        }),
      ],
    })
    expect(coverageOf('Floater plan')).toHaveTextContent('₹7,00,000')
    expect(coverageOf('Solo plan')).toHaveTextContent('₹3,00,000')
  })
})

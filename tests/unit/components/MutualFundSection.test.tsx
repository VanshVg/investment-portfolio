// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MutualFundSection } from '@/app/(app)/families/[familyId]/_components/MutualFundSection'

const ok = async () => ({ ok: true as const, id: 'h1' })

const holdings = [
  {
    id: 'h1',
    familyId: 'f1',
    memberId: null,
    category: 'mutual_fund' as const,
    managedBy: 'self' as const,
    label: 'Parag Parikh Flexi Cap',
    institution: 'PPFAS',
    principalAmount: 850000,
    periodicAmount: 15000,
    anchorDueDate: null,
    nextDueDate: null,
    dueFrequency: 'monthly' as const,
    remindersEnabled: false,
    details: { target_goal: 5000000, folio_number: 'F/9912' },
    coveredMembers: [],
  },
]

function renderSection(overrides = {}) {
  const createHolding = vi.fn(ok)
  render(
    <MutualFundSection
      familyId="f1"
      members={[]}
      holdings={holdings}
      createHolding={createHolding}
      updateHolding={ok}
      deleteHolding={ok}
      {...overrides}
    />,
  )
  return { createHolding }
}

describe('MutualFundSection', () => {
  it('shows the target goal from the details payload', () => {
    renderSection()
    expect(screen.getByText('Parag Parikh Flexi Cap')).toBeInTheDocument()
  })

  it('starts a new holding with reminders off, since a SIP auto-debits', () => {
    renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    expect(screen.getByLabelText('Send reminders')).not.toBeChecked()
  })

  it('sends target_goal as a number, not a string', async () => {
    const { createHolding } = renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Fund name'), { target: { value: 'HDFC Flexi Cap' } })
    fireEvent.change(screen.getByLabelText('Target goal'), { target: { value: '2500000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createHolding).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({
          category: 'mutual_fund',
          details: expect.objectContaining({ target_goal: 2500000 }),
        }),
      ),
    )
  })

  it('sends the next SIP / review date so the reminders toggle can actually fire', async () => {
    const { createHolding } = renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Fund name'), { target: { value: 'HDFC Flexi Cap' } })
    fireEvent.change(screen.getByLabelText('Target goal'), { target: { value: '2500000' } })
    fireEvent.change(screen.getByLabelText('SIP date'), {
      target: { value: '15-06-2027' },
    })
    fireEvent.blur(screen.getByLabelText('SIP date'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createHolding).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({ nextDueDate: '2027-06-15' }),
      ),
    )
  })

  it('sends the fund house as the top-level institution field, not a details key', async () => {
    // The fund house is stored in the same institution column the other
    // three sections use — a details.fund_house key would be rejected by the
    // strict mutual fund schema.
    const { createHolding } = renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Fund name'), { target: { value: 'HDFC Flexi Cap' } })
    fireEvent.change(screen.getByLabelText('Target goal'), { target: { value: '2500000' } })
    fireEvent.change(screen.getByLabelText('Fund house'), { target: { value: 'HDFC AMC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createHolding).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({ institution: 'HDFC AMC' }),
      ),
    )
    const input = (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect((input.details as Record<string, unknown>).fund_house).toBeUndefined()
  })

  const added = (createHolding: ReturnType<typeof vi.fn>) =>
    (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>

  it('offers SIP or Lumpsum, and Lumpsum asks for one amount and no date', () => {
    renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    const type = screen.getByLabelText('Type') as HTMLSelectElement
    expect(Array.from(type.options, (option) => option.text)).toEqual(['SIP', 'Lumpsum'])
    expect(type).toHaveValue('sip')
    expect(screen.getByLabelText('Monthly SIP')).toBeInTheDocument()
    expect(screen.getByLabelText('Invested amount')).toBeInTheDocument()
    expect(screen.queryByLabelText('Current value')).not.toBeInTheDocument()

    fireEvent.change(type, { target: { value: 'lumpsum' } })
    expect(screen.getByLabelText('Amount')).toBeInTheDocument()
    for (const label of ['Monthly SIP', 'Invested amount', 'SIP date', 'Send reminders']) {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
    }
  })

  it('saves a lumpsum with nothing recurring left on it', async () => {
    const { createHolding } = renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Fund name'), { target: { value: 'HDFC Flexi Cap' } })
    fireEvent.change(screen.getByLabelText('Target goal'), { target: { value: '2500000' } })
    // Typed as a SIP first, then changed: none of it may be saved.
    fireEvent.change(screen.getByLabelText('Monthly SIP'), { target: { value: '5000' } })
    fireEvent.click(screen.getByLabelText('Send reminders'))
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'lumpsum' } })
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '200000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createHolding).toHaveBeenCalled())
    expect(added(createHolding)).toMatchObject({
      principalAmount: 200000,
      periodicAmount: null,
      nextDueDate: null,
      dueFrequency: 'one_time',
      remindersEnabled: false,
      details: { investment_type: 'lumpsum', target_goal: 2500000 },
    })
    expect(added(createHolding).details).not.toHaveProperty('invested_as_of')
  })

  describe('invested amount', () => {
    const sip = {
      ...holdings[0],
      principalAmount: 60000,
      periodicAmount: 5000,
      anchorDueDate: '2026-01-05',
      nextDueDate: '2026-01-05',
      details: { target_goal: 5000000, investment_type: 'sip', invested_as_of: '2026-06-10' },
    }
    beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-08-20T06:00:00Z'), toFake: ['Date'] }))
    afterEach(() => void vi.useRealTimers())

    it('shows the instalments paid since it was entered', () => {
      renderSection({ holdings: [sip] })
      expect(screen.getByText('₹70,000')).toBeInTheDocument()
    })

    it('opens on the up-to-date figure and saves it with the day it was right', async () => {
      const updateHolding = vi.fn(ok)
      renderSection({ holdings: [sip], updateHolding })
      fireEvent.click(screen.getByRole('button', { name: 'Edit Parag Parikh Flexi Cap' }))
      expect(screen.getByLabelText('Invested amount')).toHaveValue(70000)
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(updateHolding).toHaveBeenCalled())
      expect((updateHolding.mock.calls[0] as unknown[])[2]).toMatchObject({
        principalAmount: 70000,
        dueFrequency: 'monthly',
        details: { invested_as_of: '2026-08-20' },
      })
    })
  })
})

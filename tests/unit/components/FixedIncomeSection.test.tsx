// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FixedIncomeSection } from '@/app/(app)/families/[familyId]/_components/FixedIncomeSection'

const ok = async () => ({ ok: true as const, id: 'h1' })

const holdings = [
  {
    id: 'h1',
    familyId: 'f1',
    memberId: null,
    category: 'fixed_income' as const,
    managedBy: 'external' as const,
    label: 'SBI 5-year FD',
    institution: 'State Bank of India',
    principalAmount: 500000,
    periodicAmount: null,
    anchorDueDate: '2026-11-01',
    nextDueDate: '2026-11-01',
    dueFrequency: 'one_time' as const,
    remindersEnabled: true,
    details: { asset_type: 'Fixed deposit', interest_rate: 7.1 },
    coveredMembers: [],
  },
]

function renderSection(overrides = {}) {
  const createHolding = vi.fn(ok)
  render(
    <FixedIncomeSection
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

describe('FixedIncomeSection', () => {
  it('shows the maturity date in Indian format', () => {
    renderSection()
    expect(screen.getByText('01-11-2026')).toBeInTheDocument()
  })

  it('writes maturity to the due date column and never to details', async () => {
    const { createHolding } = renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'HDFC FD' } })
    fireEvent.change(screen.getByLabelText('Asset type'), { target: { value: 'Fixed deposit' } })
    fireEvent.change(screen.getByLabelText('Maturity date'), { target: { value: '15-06-2028' } })
    fireEvent.blur(screen.getByLabelText('Maturity date'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createHolding).toHaveBeenCalled())
    const input = (createHolding.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect(input.nextDueDate).toBe('2028-06-15')
    expect((input.details as Record<string, unknown>).maturity_date).toBeUndefined()
  })

  it('shows a rejected payout frequency detail error next to the field, keeping what was typed', async () => {
    const createHolding = vi.fn(async () => ({
      ok: false as const,
      fieldErrors: { 'details.payout_frequency': 'Enter at least one character.' },
    }))
    renderSection({ createHolding })

    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'HDFC FD' } })
    fireEvent.change(screen.getByLabelText('Asset type'), { target: { value: 'Fixed deposit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByText('Enter at least one character.')).toBeInTheDocument(),
    )
    expect(screen.getByLabelText('Description')).toHaveValue('HDFC FD')
    expect(screen.getByLabelText('Asset type')).toHaveValue('Fixed deposit')
  })

  it('shows a rejected remarks detail error next to the field, keeping what was typed', async () => {
    // remarks is written by this form, so it needs its own slot: a field the UI
    // can populate but cannot report on fails silently if the schema ever
    // tightens, which is the defect class every section here exists to avoid.
    const createHolding = vi.fn(async () => ({
      ok: false as const,
      fieldErrors: { 'details.remarks': 'Remarks are too long.' },
    }))
    renderSection({ createHolding })

    fireEvent.click(screen.getByRole('button', { name: '+ Add holding' }))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'HDFC FD' } })
    fireEvent.change(screen.getByLabelText('Remarks'), { target: { value: 'Joint holding' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(screen.getByText('Remarks are too long.')).toBeInTheDocument())
    expect(screen.getByLabelText('Description')).toHaveValue('HDFC FD')
    expect(screen.getByLabelText('Remarks')).toHaveValue('Joint holding')
  })

  const deposit = {
    ...holdings[0],
    principalAmount: 100000,
    anchorDueDate: '2031-01-15',
    nextDueDate: '2031-01-15',
    details: { asset_type: 'FD', interest_rate: 7, start_date: '2026-01-15', payout_type: 'cumulative' },
  }
  const editing = (row: Record<string, unknown>, updateHolding: (...args: unknown[]) => ReturnType<typeof ok> = ok) => {
    renderSection({ holdings: [row], updateHolding })
    fireEvent.click(screen.getByRole('button', { name: 'Edit SBI 5-year FD' }))
  }
  const saved = async (updateHolding: ReturnType<typeof vi.fn>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateHolding).toHaveBeenCalled())
    return (updateHolding.mock.calls[0] as unknown[])[2] as { dueFrequency: string; details: Record<string, unknown> }
  }

  it('lists the calculated maturity amount', () => {
    renderSection({ holdings: [deposit] })
    expect(screen.getByText('₹1,41,478')).toBeInTheDocument()
  })

  it('fills in the calculated maturity amount, read-only, and does not store it', async () => {
    const updateHolding = vi.fn(ok)
    editing(deposit, updateHolding)
    expect(screen.getByLabelText('Maturity amount')).toHaveValue(141478)
    expect(screen.getByLabelText('Maturity amount')).toHaveAttribute('readonly')
    expect((await saved(updateHolding)).details).not.toHaveProperty('maturity_amount')
  })

  it('follows the interest rate on a cumulative deposit', () => {
    editing(deposit)
    fireEvent.change(screen.getByLabelText('Interest rate (%)'), { target: { value: '8' } })
    expect(screen.getByLabelText('Maturity amount')).toHaveValue(148595)
  })

  it('says why the rate does not move the maturity amount when interest is paid out', () => {
    editing({ ...deposit, details: { ...deposit.details, payout_type: 'payout' } })
    expect(screen.getByText('₹1,750 each time')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Interest rate (%)'), { target: { value: '8' } })
    expect(screen.getByLabelText('Maturity amount')).toHaveValue(100000)
    expect(screen.getByText('₹2,000 each time')).toBeInTheDocument()
    expect(screen.getByText(/interest is paid out along the way/i)).toBeInTheDocument()
  })

  it('replaces a figure typed before with the calculated one', async () => {
    const updateHolding = vi.fn(ok)
    editing({ ...deposit, details: { ...deposit.details, maturity_amount: 141500 } }, updateHolding)
    expect(screen.getByLabelText('Maturity amount')).toHaveValue(141478)
    expect((await saved(updateHolding)).details).not.toHaveProperty('maturity_amount')
  })

  it('keeps a figure typed before while the terms to calculate one are missing', async () => {
    const updateHolding = vi.fn(ok)
    editing({ ...deposit, details: { asset_type: 'FD', maturity_amount: 141500 } }, updateHolding)
    expect(screen.getByLabelText('Maturity amount')).toHaveValue(141500)
    expect((await saved(updateHolding)).details.maturity_amount).toBe(141500)
  })

  it('asks how often interest is paid only when it is paid out', async () => {
    const updateHolding = vi.fn(ok)
    editing(deposit, updateHolding)
    expect(screen.queryByLabelText('Payout frequency')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Payout type'), { target: { value: 'payout' } })
    const frequency = screen.getByLabelText('Payout frequency') as HTMLSelectElement
    expect(Array.from(frequency.options, (option) => option.text)).toEqual([
      'Monthly',
      'Quarterly',
      'Half-yearly',
      'Yearly',
    ])
    expect(frequency).toHaveValue('quarterly')
    expect(screen.getByText('₹1,750 each time')).toBeInTheDocument()

    const input = await saved(updateHolding)
    expect(input.details).toMatchObject({ payout_type: 'payout', payout_frequency: 'quarterly' })
    // Reminders follow the maturity date alone, never the interest payouts.
    expect(input.dueFrequency).toBe('one_time')
  })

  it('drops the payout frequency from a deposit that becomes cumulative', async () => {
    const updateHolding = vi.fn(ok)
    editing({ ...deposit, details: { ...deposit.details, payout_type: 'payout', payout_frequency: 'monthly' } }, updateHolding)
    fireEvent.change(screen.getByLabelText('Payout type'), { target: { value: 'cumulative' } })
    expect((await saved(updateHolding)).details).not.toHaveProperty('payout_frequency')
  })

  it.each([
    ['Quarterly', 'payout', 'quarterly'],
    ['half-yearly', 'payout', 'half_yearly'],
    ['Cumulative', 'cumulative', undefined],
    ['as agreed', undefined, undefined],
  ])('reads the payout frequency once typed as %s', async (typed, type, frequency) => {
    const updateHolding = vi.fn(ok)
    editing({ ...holdings[0], details: { asset_type: 'NCD', payout_frequency: typed } }, updateHolding)
    const { details } = await saved(updateHolding)
    expect(details.payout_type).toBe(type)
    expect(details.payout_frequency).toBe(frequency)
  })
})

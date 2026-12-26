// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DematSection } from '@/app/(app)/families/[familyId]/_components/DematSection'
import type { Holding, Member } from '@/lib/queries/families'

const ok = async () => ({ ok: true as const, id: 'h1' })

const member: Member = {
  id: 'm1',
  familyId: 'f1',
  name: 'Priya',
  relation: 'self',
  dateOfBirth: null,
  mobile: null,
  whatsappConsent: false,
  whatsappConsentAt: null,
  removed: false,
}

const account: Holding = {
  id: 'h1',
  familyId: 'f1',
  memberId: 'm1',
  category: 'demat',
  managedBy: 'external',
  label: 'Zerodha',
  institution: null,
  principalAmount: null,
  periodicAmount: null,
  anchorDueDate: null,
  nextDueDate: null,
  dueFrequency: 'one_time',
  remindersEnabled: false,
  details: { bo_id: '1208160012345678' },
  coveredMembers: [],
}

function renderSection(createHolding: () => ReturnType<typeof ok> = ok) {
  render(
    <DematSection
      familyId="f1"
      members={[member]}
      holdings={[account]}
      createHolding={createHolding}
      updateHolding={ok}
      deleteHolding={ok}
    />,
  )
}

describe('DematSection', () => {
  it('lists the company, holder, BO ID and who manages it', () => {
    renderSection()
    const row = screen.getByText('Zerodha').closest('tr')!
    expect(row).toHaveTextContent('Priya')
    expect(row).toHaveTextContent('1208160012345678')
    expect(row).toHaveTextContent('External')
  })

  it('saves an account with no amount, date or reminder', async () => {
    const createHolding = vi.fn(ok)
    renderSection(createHolding)
    fireEvent.click(screen.getByRole('button', { name: '+ Add demat account' }))
    fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'Groww' } })
    fireEvent.change(screen.getByLabelText('Family member'), { target: { value: 'm1' } })
    fireEvent.change(screen.getByLabelText('BO ID'), { target: { value: 'IN30021412345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createHolding).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({
          category: 'demat',
          label: 'Groww',
          memberId: 'm1',
          principalAmount: null,
          periodicAmount: null,
          nextDueDate: null,
          dueFrequency: 'one_time',
          remindersEnabled: false,
          details: { bo_id: 'IN30021412345678' },
        }),
      ),
    )
  })

  it('asks for one person rather than offering the whole family', () => {
    renderSection()
    fireEvent.click(screen.getByRole('button', { name: '+ Add demat account' }))
    const select = screen.getByLabelText('Family member') as HTMLSelectElement
    expect(Array.from(select.options, (option) => option.text)).toEqual(['Choose a member', 'Priya'])
  })
})

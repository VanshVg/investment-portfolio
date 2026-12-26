// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { LearningLinks } from '@/app/(app)/learn/_components/LearningLinks'
import type { ActionResult } from '@/lib/actions/result'

const ok = async (): Promise<ActionResult> => ({ ok: true, id: 'l1' })
const links = [
  { id: 'l1', topic: 'life_insurance' as const, title: 'Term cover explained', url: 'https://www.youtube.com/watch?v=x' },
  { id: 'l2', topic: 'mutual_fund' as const, title: 'SIP or lumpsum', url: 'https://www.example.com/sip' },
]

function renderLinks(createLink: (input: unknown) => Promise<ActionResult> = ok) {
  render(<LearningLinks links={links} createLink={createLink} updateLink={ok} deleteLink={ok} />)
}
const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!

describe('LearningLinks', () => {
  it('groups links under their policy type and opens them safely in a new tab', () => {
    renderLinks()
    const life = within(section('Life insurance'))
    const link = life.getByRole('link', { name: /Term cover explained/ })
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=x')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(life.getByText('YouTube')).toBeInTheDocument()
    expect(life.queryByText('SIP or lumpsum')).not.toBeInTheDocument()
    expect(within(section('Mutual funds')).getByText('example.com')).toBeInTheDocument()
  })

  it('adds a link to the section its button belongs to', async () => {
    const createLink = vi.fn(ok)
    renderLinks(createLink)
    const demat = within(section('Demat accounts'))
    fireEvent.click(demat.getByRole('button', { name: '+ Add link' }))
    fireEvent.change(demat.getByLabelText('Title'), { target: { value: 'Opening an account' } })
    fireEvent.change(demat.getByLabelText('Link'), { target: { value: 'youtu.be/abc' } })
    fireEvent.click(demat.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(createLink).toHaveBeenCalledWith({ topic: 'demat', title: 'Opening an account', url: 'youtu.be/abc' }),
    )
  })

  it('shows a refused title and link beside their fields', async () => {
    renderLinks(async () => ({ ok: false, fieldErrors: { title: 'bad title', url: 'bad link' } }))
    const life = within(section('Life insurance'))
    fireEvent.click(life.getByRole('button', { name: '+ Add link' }))
    fireEvent.click(life.getByRole('button', { name: 'Save' }))
    expect(await life.findByText('bad title')).toBeInTheDocument()
    expect(life.getByText('bad link')).toBeInTheDocument()
  })
})

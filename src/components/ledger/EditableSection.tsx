'use client'

import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import { withoutSettled } from '@/lib/actions/field-errors'
import type { ActionResult } from '@/lib/actions/result'
import {
  buttonClass,
  EMPTY_LIST,
  FULL_ROW,
  PAGE_LEAD,
  PAGE_TITLE,
  SECTION_LEAD,
  SECTION_TITLE,
  TABLE,
  TABLE_HEAD_ROW,
  TABLE_WRAP,
  TH,
} from '@/components/ui/styles'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ConfirmDelete } from './ConfirmDelete'

/**
 * `SNUG` sizes a column to exactly its content.
 *
 * A 1% width on a table that cannot honour it is the standard way to say
 * "shrink to fit": the browser gives the column its content width and hands
 * the leftover to the columns that asked for nothing. It only works if the
 * cells also refuse to wrap, so every SNUG column's cells carry
 * `whitespace-nowrap` — the two go together.
 *
 * Use it for anything of bounded width: a figure, a date, a name, a pill.
 * Leave `width` off the one or two columns holding free text, so they absorb
 * the slack instead of it being spread evenly over columns that don't need it.
 *
 * Hand-picked percentages were tried first and are what this replaces. They
 * are guesses about content the component cannot see, and they went wrong in
 * both directions at once: a 24% column holding a 130px fund name sat beside
 * a 15% column whose right-aligned figure left the gap on its own left edge,
 * while a 15% member column wrapped "Rajeshkumar Patel" onto two lines and
 * doubled every row's height.
 */
const SNUG = '1%'

export interface Column {
  key: string
  label: string
  /** Omit to absorb leftover space; `SNUG` to shrink to content. */
  width?: string
  /**
   * Set this on every column whose cells render a figure. Money is read by
   * scanning the last digit, so those cells are right-aligned — and a header
   * left alone then sits at the opposite end of the column from the numbers
   * it names, which reads as two unrelated columns rather than one.
   */
  align?: 'right'
}

export { SNUG }

type Mode<T> = { kind: 'idle' } | { kind: 'new' } | { kind: 'edit'; row: T }

export interface EditableSectionProps<T, D> {
  title: string
  description?: string
  /**
   * 1 when this section is the page itself (the families list), so its title
   * is the page's h1 and its add button the page's primary action.
   */
  headingLevel?: 1 | 2
  /** Rendered between the heading and the table, e.g. a search box. */
  toolbar?: React.ReactNode
  columns: Column[]
  rows: T[]
  rowKey: (row: T) => string
  rowLabel: (row: T) => string
  renderRead: (row: T) => React.ReactNode
  /** Shown across the full width under a row; null for a row with nothing more to say. */
  renderBelow?: (row: T) => React.ReactNode
  renderEdit: (
    draft: D,
    set: (patch: Partial<D>) => void,
    errors: Record<string, string>,
  ) => React.ReactNode
  renderDetails?: (
    draft: D,
    set: (patch: Partial<D>) => void,
    errors: Record<string, string>,
  ) => React.ReactNode
  /** Required whenever `editable` is not false — it is only called in edit mode. */
  toDraft?: (row: T) => D
  emptyDraft: () => D
  /** When false, rows are add-and-delete only and no Edit button is rendered. */
  editable?: boolean
  onSave: (draft: D, id: string | null) => Promise<ActionResult>
  /** Called with the new row's id after an add succeeds, e.g. to open it. */
  onCreated?: (id: string) => void
  onDelete: (id: string) => Promise<ActionResult>
  /** Delete is offered only when its consequences can be stated. */
  deleteConfirm?: (row: T) => { title: string; body: string; requireTyping?: string }
  addLabel: string
  emptyMessage: string
}

/**
 * The shared row-editing mechanism for every ledger table.
 *
 * A row commits as a unit rather than per field, because two of the validation
 * rules this app relies on are whole-row: the consent/mobile check constraint
 * and the strict per-category details schemas. Neither can be evaluated from a
 * single field, and a per-field save would attribute the resulting violation to
 * whichever field happened to blur last.
 */
export function EditableSection<T, D>({
  title,
  description,
  headingLevel = 2,
  toolbar,
  columns,
  rows,
  rowKey,
  rowLabel,
  renderRead,
  renderBelow,
  renderEdit,
  renderDetails,
  toDraft,
  emptyDraft,
  editable = true,
  onSave,
  onCreated,
  onDelete,
  deleteConfirm,
  addLabel,
  emptyMessage,
}: EditableSectionProps<T, D>) {
  const [mode, setMode] = useState<Mode<T>>({ kind: 'idle' })
  const [draft, setDraft] = useState<D | null>(null)
  const [original, setOriginal] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<T | null>(null)
  // What to open once the advisor agrees to lose the changes; idle just closes.
  const [discardingFor, setDiscardingFor] = useState<Mode<T> | null>(null)
  const [pending, startTransition] = useTransition()
  const editorRef = useRef<HTMLTableRowElement>(null)

  // Focus the first control whenever an editor opens, so a run of records can be
  // entered without reaching for the mouse.
  useEffect(() => {
    if (mode.kind === 'idle') return
    editorRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [mode])

  const dirty = draft !== null && JSON.stringify(draft) !== original

  function open(next: Mode<T>) {
    // toDraft is only reachable in edit mode, which `editable` gates.
    const seed = next.kind === 'edit' && toDraft ? toDraft(next.row) : emptyDraft()
    setDraft(seed)
    setOriginal(JSON.stringify(seed))
    setErrors({})
    setFormError(null)
    setMode(next)
  }

  function close() {
    setMode({ kind: 'idle' })
    setDraft(null)
    setErrors({})
    setFormError(null)
  }

  function proceed(next: Mode<T>) {
    if (next.kind === 'idle') close()
    else open(next)
  }

  function cancel() {
    request({ kind: 'idle' })
  }

  // Every entry point that would replace the open draft — Cancel, Escape,
  // switching to a different row's Edit, or starting a new row — must go
  // through the same guard. Without it, the dirty check only protected the
  // one path that happened to call it.
  function request(next: Mode<T>) {
    if (dirty) setDiscardingFor(next)
    else proceed(next)
  }

  function set(patch: Partial<D>) {
    setErrors((current) => (draft === null ? current : withoutSettled(current, draft as object, patch)))
    setDraft((current) => (current === null ? current : { ...current, ...patch }))
  }

  function save() {
    if (draft === null) return
    const id = mode.kind === 'edit' ? rowKey(mode.row) : null

    startTransition(async () => {
      const result = await onSave(draft, id)

      if (!result.ok) {
        // The editor stays open holding what was typed. Never discard input.
        setErrors(result.fieldErrors ?? {})
        setFormError(result.formError ?? null)
        return
      }

      // An added row with a page of its own is opened straight away. The
      // editor stays up, still "Saving…", until that page replaces it:
      // closing first flashed the table, new row and all, before the
      // navigation. Called inside a transition again because updates after
      // an `await` fall outside the one that started this save.
      if (id === null && onCreated) {
        const newId = result.id
        startTransition(() => onCreated(newId))
        return
      }

      // Otherwise the editor closes and the saved row shows in the table. It
      // used to reopen blank after an add, for entering a run of records, but
      // the advisor read the fresh form as a second record being started.
      close()
    })
  }

  function remove(row: T) {
    startTransition(async () => {
      const result = await onDelete(rowKey(row))
      if (!result.ok) {
        // Never discard input: a rejected delete keeps the dialog (and
        // whatever was typed into its confirmation field) in place.
        setFormError(result.formError ?? 'Could not delete.')
        return
      }
      setConfirming(null)
    })
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (
      event.key === 'Enter' &&
      !(event.target instanceof HTMLTextAreaElement) &&
      !(event.target instanceof HTMLSelectElement)
    ) {
      event.preventDefault()
      save()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  const editing = mode.kind !== 'idle' && draft !== null
  const editingId = mode.kind === 'edit' ? rowKey(mode.row) : null
  const colSpan = columns.length + 1
  const confirmingId = confirming ? rowKey(confirming) : null
  const Heading = headingLevel === 1 ? 'h1' : 'h2'

  // The editor opens in the place of the row it edits, not at the foot of the
  // table: a row that jumps to the bottom the moment Edit is clicked makes
  // the advisor hunt for what they just picked. A new row opens at the top,
  // directly under the Add button that opened it.
  function editorRow() {
    if (!editing || draft === null) return null
    return (
      <tr ref={editorRef} onKeyDown={onKeyDown} className="border-b border-line last:border-0">
        <td colSpan={colSpan} className="p-0">
          <div className={`${FULL_ROW} border-l-[3px] border-l-navy bg-[#fbfaf6] px-4 py-4`}>
            <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.05em] text-navy">
              {mode.kind === 'edit' ? `Editing ${rowLabel(mode.row)}` : addLabel}
            </p>
            {/* Every field is laid out with its label on show, instead of
                being squeezed into the column it is displayed in — a member
                name cut to "Rajesl" or a date cut to "15-03-20" is not
                something the advisor can check before saving. */}
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 md:grid-cols-4">
              {renderEdit(draft, set, errors)}
            </div>
            {renderDetails && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                  More details
                </p>
                <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 md:grid-cols-4">
                  {renderDetails(draft, set, errors)}
                </div>
              </div>
            )}
            {formError && (
              <p role="alert" className="mt-3 text-[12.5px] text-rust">
                {formError}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={save}
                disabled={pending}
                className={buttonClass('primary', 'sm')}
              >
                {pending ? 'Saving…' : 'Save'}
              </button>
              <button type="button" onClick={cancel} className={buttonClass('secondary', 'sm')}>
                Cancel
              </button>
              <span className="ml-1 text-[11.5px] text-ink-soft">
                Enter to save · Esc to cancel · <span className="text-rust">*</span> required
              </span>
            </div>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <section className={headingLevel === 1 ? '' : 'mt-10'}>
      <div
        className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-3 ${
          headingLevel === 1 ? 'pb-5 pt-7' : ''
        }`}
      >
        <div className="min-w-0">
          <Heading className={headingLevel === 1 ? PAGE_TITLE : SECTION_TITLE}>{title}</Heading>
          {description && (
            <p className={headingLevel === 1 ? PAGE_LEAD : SECTION_LEAD}>{description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => request({ kind: 'new' })}
          className={headingLevel === 1 ? buttonClass('primary', 'md') : buttonClass('secondary', 'sm')}
        >
          + {addLabel}
        </button>
      </div>

      {toolbar && <div className="mt-3">{toolbar}</div>}

      <div className={`mt-3 ${TABLE_WRAP}`}>
        <table className={TABLE}>
          {(rows.length > 0 || editing) && (
            <thead>
              <tr className={TABLE_HEAD_ROW}>
                {columns.map((column) => (
                  // Headers never wrap. A two-line header pushes the whole row
                  // taller and puts the column's name further from its data than
                  // the data of the column beside it.
                  <th
                    key={column.key}
                    style={{ width: column.width }}
                    className={`${TH} ${column.align === 'right' ? 'text-right' : ''} ${column.width ? '' : 'min-w-[11rem]'}`}
                  >
                    {column.label}
                  </th>
                ))}
                {/* Snug like any other bounded column, or it competes with the
                    free-text column for the leftover and the slack lands in two
                    places instead of one. */}
                <th style={{ width: SNUG }} className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
          )}
          <tbody>
            {mode.kind === 'new' && editorRow()}

            {rows.length === 0 && !editing && (
              <tr>
                <td colSpan={colSpan} className="p-0">
                  <p className={EMPTY_LIST}>{emptyMessage}</p>
                </td>
              </tr>
            )}

            {rows.map((row) => {
              const id = rowKey(row)
              if (id === editingId) return <Fragment key={id}>{editorRow()}</Fragment>
              const label = rowLabel(row)
              const below = renderBelow?.(row)

              return (
                <Fragment key={id}>
                  <tr
                    className={below ? '' : 'border-b border-line last:border-0 hover:bg-paper/40'}
                  >
                    {renderRead(row)}
                    {/* Both buttons read as plain verbs on screen and carry the
                        row's name only in their accessible name. The name has to
                        stay there: every row renders the same two verbs, so
                        without it a screen reader announces a column of identical
                        "Delete" buttons, and a test locator matches every row's
                        at once instead of one — a bare "Delete" once matched over
                        a thousand elements here. Keep it as aria-label rather
                        than hidden text, which would duplicate the name already
                        shown in the row and make it ambiguous to match. */}
                    <td className="whitespace-nowrap px-2 py-1.5 text-right">
                      {editable && (
                        <button
                          type="button"
                          aria-label={`Edit ${label}`}
                          onClick={() => request({ kind: 'edit', row })}
                          className={buttonClass('quiet', 'xs')}
                        >
                          Edit
                        </button>
                      )}
                      {/* Delete is offered only where its consequences can be
                          stated — an unexplained destructive action is worse
                          than no action. */}
                      {deleteConfirm && (
                        <button
                          type="button"
                          aria-label={`Delete ${label}`}
                          onClick={() => {
                            setFormError(null)
                            setConfirming(row)
                          }}
                          className={`${buttonClass('quiet', 'xs')} hover:!bg-rust-bg hover:!text-rust`}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                  {below && (
                    <tr className="border-b border-line last:border-0">
                      <td colSpan={colSpan} className="p-0">
                        <div className={`${FULL_ROW} px-3 pb-3`}>{below}</div>
                      </td>
                    </tr>
                  )}
                  {/* The confirmation opens under the row it would delete,
                      not below the whole table, so there is no doubt which
                      record it is about. */}
                  {id === confirmingId && deleteConfirm && confirming && (
                    <tr className="border-b border-line last:border-0">
                      <td colSpan={colSpan} className="p-0">
                        <div className={`${FULL_ROW} p-2`}>
                          <ConfirmDelete
                            {...deleteConfirm(confirming)}
                            error={editing ? null : formError}
                            pending={pending}
                            onConfirm={() => remove(confirming)}
                            onCancel={() => {
                              setFormError(null)
                              setConfirming(null)
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {discardingFor && (
        <ConfirmDialog
          title="Discard your changes?"
          body="What you have typed here has not been saved."
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          danger
          onCancel={() => setDiscardingFor(null)}
          onConfirm={() => {
            setDiscardingFor(null)
            proceed(discardingFor)
          }}
        />
      )}
    </section>
  )
}

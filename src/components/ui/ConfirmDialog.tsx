'use client'

import { useId, useLayoutEffect, useRef } from 'react'
import { buttonClass } from './styles'

/**
 * A yes-or-no question over the page, in place of the browser's own confirm
 * box. A native modal `<dialog>`, so the browser keeps focus inside it and
 * the page behind it inert.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  cancelLabel?: string
  /** Confirming loses something. */
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  // Closed on the way out, not just removed: closing is what hands focus back
  // to the control that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      // Escape. The parent decides whether the dialog goes, by unmounting it.
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-navy-deep/45"
    >
      <h2 id={`${id}-title`} className="font-serif text-[17px] font-semibold text-navy">
        {title}
      </h2>
      <p id={`${id}-body`} className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
        {body}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {/* First, so it takes focus: Enter straight away does the safe thing. */}
        <button type="button" onClick={onCancel} className={buttonClass('secondary', 'md')}>
          {cancelLabel}
        </button>
        <button type="button" onClick={onConfirm} className={buttonClass(danger ? 'danger' : 'primary', 'md')}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}

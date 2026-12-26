import '@testing-library/jest-dom/vitest'
import { config } from 'dotenv'

config({ path: '.env.local', quiet: true })

// jsdom has the dialog element but not its modal methods.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
}

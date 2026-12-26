import { z } from 'zod'
import { MAX_LENGTH, requiredText } from './fields'

/** In the order the page shows them. Mirrors learning_links_topic_known. */
export const learningTopics = [
  'life_insurance',
  'health_insurance',
  'other_insurance',
  'mutual_fund',
  'fixed_income',
  'demat',
] as const

/**
 * A web address, or null. Whatever is not already http(s) is read as an
 * address typed without its scheme, so "javascript:…" and "mailto:…" come out
 * malformed instead of being let through.
 */
function toWebAddress(text: string): string | null {
  const address = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(address)
    return url.hostname.includes('.') && !url.username ? address : null
  } catch {
    return null
  }
}

export const learningLinkInput = z.object({
  topic: z.enum(learningTopics, { error: 'Choose a policy type.' }),
  title: requiredText('Title', MAX_LENGTH.label),
  url: requiredText('Link', 2000).transform((text, ctx) => {
    const address = toWebAddress(text)
    if (address === null) {
      ctx.addIssue({ code: 'custom', message: 'Enter a web address, such as https://youtube.com/…' })
      return z.NEVER
    }
    return address
  }),
})

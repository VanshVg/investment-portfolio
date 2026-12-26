import { describe, expect, it } from 'vitest'
import { learningLinkInput } from '@/lib/validation/learning'

const link = { topic: 'life_insurance', title: 'What is term cover?', url: 'https://youtu.be/abc' }
const url = (value: string) => {
  const result = learningLinkInput.safeParse({ ...link, url: value })
  return result.success ? result.data.url : result.error.issues[0].message
}

describe('learningLinkInput', () => {
  it('accepts a link, and adds https when it was left off', () => {
    expect(url('https://youtu.be/abc')).toBe('https://youtu.be/abc')
    expect(url(' www.example.com/ulip?a=1 ')).toBe('https://www.example.com/ulip?a=1')
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', 'mailto:a@example.com', 'not a link', 'https://localhost'])(
    'refuses %s',
    (value) => {
      expect(url(value)).toBe('Enter a web address, such as https://youtube.com/…')
    },
  )

  it('needs a link, a title and a known topic', () => {
    expect(url('  ')).toBe('Link is required.')
    expect(learningLinkInput.safeParse({ ...link, title: '' }).success).toBe(false)
    expect(learningLinkInput.safeParse({ ...link, topic: 'crypto' }).success).toBe(false)
  })
})

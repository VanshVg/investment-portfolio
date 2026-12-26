export interface SectionCounts {
  members: number
  life: number
  general: number
  mutual: number
  fixed: number
  demat: number
}

const ITEMS: { href: string; label: string; key: keyof SectionCounts }[] = [
  { href: '#members', label: 'Members', key: 'members' },
  { href: '#life', label: 'Life insurance', key: 'life' },
  { href: '#general', label: 'General insurance', key: 'general' },
  { href: '#mutual', label: 'Mutual funds', key: 'mutual' },
  { href: '#fixed', label: 'Fixed income', key: 'fixed' },
  { href: '#demat', label: 'Demat accounts', key: 'demat' },
]

/**
 * The workspace is one scrolling page rather than tabs, so that no household
 * data is ever a click away. This is what keeps the length navigable.
 *
 * It sits inside the content column rather than bleeding past it: a bar
 * wider than every card beneath it reads as a stray line, not a toolbar.
 * On a phone it is one line that scrolls sideways, edge to edge: wrapped, it
 * stuck three rows of links over the data.
 * The labels match the section headings they jump to, word for word.
 */
export function SectionNav({ counts }: { counts: SectionCounts }) {
  return (
    <nav
      aria-label="Sections"
      className="sticky top-0 z-10 -mx-5 mt-6 flex gap-1 overflow-x-auto border-b border-line bg-paper/95 px-2.5 py-2 backdrop-blur [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {ITEMS.map((item) => (
        <a
          key={item.href}
          href={item.href}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] text-ink-soft hover:bg-paper-raised hover:text-navy"
        >
          {item.label}
          <span className="rounded-full bg-line/60 px-1.5 font-mono text-[11px] text-ink">
            {counts[item.key]}
          </span>
        </a>
      ))}
    </nav>
  )
}

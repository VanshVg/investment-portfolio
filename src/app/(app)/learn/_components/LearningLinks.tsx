'use client'

import { EditableSection, SNUG } from '@/components/ledger/EditableSection'
import { TextField } from '@/components/ledger/Field'
import { learningTopics } from '@/lib/validation/learning'
import type { LearningLink, LearningTopic } from '@/lib/queries/learning'
import type { ActionResult } from '@/lib/actions/result'

const TOPIC_TITLES: Record<LearningTopic, string> = {
  life_insurance: 'Life insurance',
  health_insurance: 'Health insurance',
  other_insurance: 'Vehicle and other insurance',
  mutual_fund: 'Mutual funds',
  fixed_income: 'Fixed income',
  demat: 'Demat accounts',
}

type Draft = Pick<LearningLink, 'title' | 'url'>

const CELL = 'px-3 py-2.5'

/** Where a link leads, so a video can be told from an article before opening it. */
function siteName(url: string): string {
  const host = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url
  return /(^|\.)(youtube\.com|youtu\.be)$/.test(host) ? 'YouTube' : host
}

/** One short list per policy type; a link's type is the list it was added to. */
export function LearningLinks({
  links,
  createLink,
  updateLink,
  deleteLink,
}: {
  links: LearningLink[]
  createLink: (input: unknown) => Promise<ActionResult>
  updateLink: (id: string, input: unknown) => Promise<ActionResult>
  deleteLink: (id: string) => Promise<ActionResult>
}) {
  return learningTopics.map((topic) => (
    <EditableSection<LearningLink, Draft>
      key={topic}
      title={TOPIC_TITLES[topic]}
      columns={[
        { key: 'title', label: 'Title' },
        { key: 'site', label: 'Site', width: SNUG },
      ]}
      rows={links.filter((link) => link.topic === topic)}
      rowKey={(row) => row.id}
      rowLabel={(row) => row.title}
      renderRead={(row) => (
        <>
          <td className={CELL}>
            <a
              href={row.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-navy underline-offset-2 hover:underline"
            >
              {row.title}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </td>
          <td className={`whitespace-nowrap ${CELL} text-ink-soft`}>{siteName(row.url)}</td>
        </>
      )}
      renderEdit={(draft, set, errors) => (
        <>
          <TextField
            id={`${topic}-title`}
            required
            label="Title"
            value={draft.title}
            onChange={(title) => set({ title })}
            error={errors.title}
            className="md:col-span-2"
          />
          <TextField
            id={`${topic}-url`}
            required
            label="Link"
            value={draft.url}
            onChange={(url) => set({ url })}
            error={errors.url}
            placeholder="https://youtube.com/…"
            className="md:col-span-2"
          />
        </>
      )}
      toDraft={({ title, url }) => ({ title, url })}
      emptyDraft={() => ({ title: '', url: '' })}
      onSave={(draft, id) =>
        id === null ? createLink({ topic, ...draft }) : updateLink(id, { topic, ...draft })
      }
      onDelete={deleteLink}
      deleteConfirm={(row) => ({
        title: `Delete ${row.title}?`,
        body: 'This removes the link from this page.',
      })}
      addLabel="Add link"
      emptyMessage="No links yet."
    />
  ))
}

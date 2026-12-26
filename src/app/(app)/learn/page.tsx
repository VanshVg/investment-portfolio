import { createServerSupabase } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/PageHeader'
import { listLearningLinks } from '@/lib/queries/learning'
import { createLink, deleteLink, updateLink } from './actions'
import { LearningLinks } from './_components/LearningLinks'

export const metadata = { title: 'Learn' }

export default async function LearnPage() {
  const links = await listLearningLinks(await createServerSupabase())

  return (
    <div>
      <PageHeader
        title="Learn"
        description="Articles and videos that explain each kind of policy, to read or to share with a client."
      />
      <LearningLinks
        links={links}
        createLink={createLink}
        updateLink={updateLink}
        deleteLink={deleteLink}
      />
    </div>
  )
}

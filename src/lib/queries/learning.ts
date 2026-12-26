import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/db/types.generated'
import type { learningTopics } from '@/lib/validation/learning'

export type LearningTopic = (typeof learningTopics)[number]

export interface LearningLink {
  id: string
  topic: LearningTopic
  title: string
  url: string
}

export async function listLearningLinks(client: SupabaseClient<Database>): Promise<LearningLink[]> {
  const { data, error } = await client
    .from('learning_links')
    .select('id, topic, title, url')
    .order('created_at', { ascending: true })
  if (error) throw new Error(`learning link listing failed: ${error.message}`)
  return (data ?? []).map((row) => ({ ...row, topic: row.topic as LearningTopic }))
}

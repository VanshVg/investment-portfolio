'use server'

import { revalidatePath } from 'next/cache'
import { createServerSupabase } from '@/lib/supabase/server'
import { learningLinkInput } from '@/lib/validation/learning'
import { fromEmptyWrite, fromPostgrestError, fromZodError, type ActionResult } from '@/lib/actions/result'

export async function createLink(input: unknown): Promise<ActionResult> {
  const parsed = learningLinkInput.safeParse(input)
  if (!parsed.success) return fromZodError(parsed.error)

  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('learning_links').insert(parsed.data).select('id').single()
  if (error) return fromPostgrestError(error)

  revalidatePath('/learn')
  return { ok: true, id: data!.id }
}

export async function updateLink(id: string, input: unknown): Promise<ActionResult> {
  const parsed = learningLinkInput.safeParse(input)
  if (!parsed.success) return fromZodError(parsed.error)

  const supabase = await createServerSupabase()
  // `.select('id')` tells a real write from RLS silently keeping the row.
  const { data, error } = await supabase
    .from('learning_links')
    .update(parsed.data)
    .eq('id', id)
    .select('id')
  if (error) return fromPostgrestError(error)
  if (!data || data.length === 0) return fromEmptyWrite()

  revalidatePath('/learn')
  return { ok: true, id }
}

export async function deleteLink(id: string): Promise<ActionResult> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('learning_links').delete().eq('id', id).select('id')
  if (error) return fromPostgrestError(error)
  if (!data || data.length === 0) return fromEmptyWrite()

  revalidatePath('/learn')
  return { ok: true, id }
}

import Link from 'next/link'
import { Logo } from '@/components/ui/Logo'
import { PrimaryNav } from '@/components/ui/PrimaryNav'
import { BRAND } from '@/config/brand'
import { createServerSupabase } from '@/lib/supabase/server'
import { signOut } from './actions'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <div className="min-h-screen">
      <header className="bg-gradient-to-b from-navy to-navy-deep px-5 py-3.5 text-white">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-4">
          {/* The masthead is the way home from anywhere, as it is on most
              sites. Home is the families list. Named after the brand, not
              "families": Playwright matches names by substring, and a second
              link containing "families" would collide with the family page's
              own "← All families". */}
          <Link
            href="/families"
            aria-label={`${BRAND.name} home`}
            className="rounded-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c9b77e]"
          >
            <Logo />
          </Link>
          {/* On a phone the logo takes the whole width, so the account
              details get a strip of their own beneath it: email on the left,
              a Sign out button big enough to tap on the right. From `sm` up
              they sit side by side at the masthead's right-hand edge. */}
          <div className="flex w-full items-center justify-between gap-3 border-t border-white/10 pt-3 text-[13px] text-[#c3cbdb] sm:w-auto sm:gap-4 sm:border-0 sm:pt-0">
            <p className="min-w-0 truncate">{user?.email}</p>
            <form action={signOut} className="shrink-0">
              <button
                type="submit"
                className="rounded-md border border-white/25 px-3 py-1.5 font-medium hover:bg-white/10 hover:text-white"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <PrimaryNav />

      <main className="mx-auto max-w-[1120px] px-5 pb-20">{children}</main>
    </div>
  )
}

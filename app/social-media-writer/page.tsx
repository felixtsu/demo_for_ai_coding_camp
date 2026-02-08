import { createClient } from '@/lib/supabase/server'
import { getRewriteUsageSummary } from '@/lib/rewrite/access'
import { redirect } from 'next/navigation'
import { SocialMediaWriterForm } from './social-media-writer-form'

export default async function SocialMediaWriterPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?redirect=/social-media-writer')
  }

  const usageSummary = await getRewriteUsageSummary(supabase, user.id)

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-12 px-16 py-16">
      <header className="flex flex-col gap-2 text-center sm:text-left">
        <h1 className="text-4xl font-semibold leading-[1.2] tracking-[-0.02em] text-[#1E1E1E]">
          社群貼文改寫
        </h1>
        <p className="text-xl font-normal leading-[1.4] text-[#757575]">
          輸入想發布的內容並選擇平台，我們會為你改寫成更適合社群的語氣與表達。
        </p>
      </header>
      <SocialMediaWriterForm initialUsage={usageSummary} />
    </div>
  )
}




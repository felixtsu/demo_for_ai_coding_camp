'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { trackGAEvent } from '@/lib/analytics/ga4-client'

type RewriteUsage = {
  hasSubscription: boolean
  planId?: string
  planName?: string
  quota?: number
  remaining?: number
  renewsAt?: string
  used?: number
}

type PlatformOutput = {
  platform: string
  optimizedContent: string
  flaggedHashtags: string[]
}

type SocialMediaWriterFormProps = {
  initialUsage: RewriteUsage
}

const PLATFORMS = ['小紅書', 'Instagram', 'X', 'Threads']

const formatRenewalDate = (isoString?: string) => {
  if (!isoString) return null
  try {
    return new Intl.DateTimeFormat('zh-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(isoString))
  } catch {
    return null
  }
}

export function SocialMediaWriterForm({ initialUsage }: SocialMediaWriterFormProps) {
  const [inputText, setInputText] = useState('')
  const [outputs, setOutputs] = useState<PlatformOutput[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null)
  const [usage, setUsage] = useState<RewriteUsage>(initialUsage)
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([])
  const hasTrackedStart = useRef(false)

  const quota = usage.quota ?? 0
  const remaining = usage.remaining ?? 0
  const used = usage.used ?? (quota > 0 ? quota - remaining : 0)
  const usageProgress = useMemo(
    () => (quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0),
    [quota, used]
  )
  const renewalDate = useMemo(() => formatRenewalDate(usage.renewsAt), [usage.renewsAt])
  const isQuotaDepleted = usage.hasSubscription && quota > 0 && remaining <= 0

  useEffect(() => {
    if (hasTrackedStart.current) return
    trackGAEvent('start_social_media_writer', {
      has_subscription: usage.hasSubscription ? 'yes' : 'no',
      plan_id: usage.planId,
    })
    hasTrackedStart.current = true
  }, [usage.hasSubscription, usage.planId])

  const togglePlatform = (platform: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!inputText.trim()) return
    if (selectedPlatforms.length === 0) {
      setError('請至少選擇一個發布平台')
      return
    }

    setError(null)
    setLoading(true)
    setOutputs([])

    try {
      const response = await fetch('/api/social-media-writer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: inputText, platforms: selectedPlatforms }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || '改寫失敗')
      }

      const data = await response.json()
      setOutputs(data.outputs || [])
      trackGAEvent('social_media_writer_success', {
        characters: inputText.length,
        plan_id: usage.planId,
        platforms: selectedPlatforms.join(','),
      })

      if (data.usage) {
        setUsage((prev) => ({
          ...prev,
          ...(data.usage as RewriteUsage),
        }))
      }

      if (data.error) {
        setError(data.error)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '改寫失敗，請再試一次')
    } finally {
      setLoading(false)
    }
  }

  async function handleCopy(platform: string, content: string) {
    if (!content) return
    try {
      await navigator.clipboard.writeText(content)
      setCopiedPlatform(platform)
      setTimeout(() => setCopiedPlatform(null), 2000)
    } catch (copyError) {
      console.error('Copy failed', copyError)
      setError('複製失敗，請稍後再試')
    }
  }

  return (
    <section className="rounded-lg border border-[#D9D9D9] bg-white p-6 sm:p-10">
      <div className="grid gap-10 lg:grid-cols-2">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          <div className="space-y-3 rounded-lg border border-[#D9D9D9] bg-white p-5">
            {usage.hasSubscription ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1E1E1E]">
                    {usage.planName ?? '訂閱方案'}
                  </span>
                  <span className="text-sm font-semibold text-[#1E1E1E]">
                    今日剩餘 {remaining}/{quota}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F5F5F5]">
                  <div
                    className="h-full rounded-full bg-[#1E1E1E] transition-all"
                    style={{ width: `${usageProgress}%` }}
                    aria-hidden="true"
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-normal text-[#757575]">
                  <span>已使用 {used} 次</span>
                  {renewalDate && <span>週期結束：{renewalDate}</span>}
                </div>
                {isQuotaDepleted && (
                  <div className="rounded-lg border border-[#D9D9D9] bg-[#F5F5F5] px-3 py-2 text-xs font-normal text-[#1E1E1E]">
                    今日配額已用罄，您可以升級方案或等待配額重置。
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3 text-center">
                <p className="text-sm font-normal text-[#757575]">
                  此功能僅限付費訂閱用戶使用，請先選擇適合您的方案。
                </p>
                <Link
                  href="/pricing"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#767676] bg-[#E3E3E3] px-4 py-2 text-xs font-normal text-[#1E1E1E] transition hover:bg-[#D9D9D9]"
                >
                  查看方案
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="input-text"
                className="text-base font-semibold leading-[1.4] text-[#1E1E1E]"
              >
                輸入想發布的內容
              </label>
              <textarea
                id="input-text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                rows={10}
                required
                placeholder="請輸入想發布的社群貼文或素材…"
                className="min-h-[240px] w-full resize-none rounded-lg border border-[#D9D9D9] bg-white px-5 py-4 text-base font-normal leading-[1.4] text-[#1E1E1E] transition focus:border-[#1E1E1E] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <span className="text-base font-semibold leading-[1.4] text-[#1E1E1E]">
                發布平台
              </span>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map((platform) => {
                  const checked = selectedPlatforms.includes(platform)
                  return (
                    <label
                      key={platform}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
                        checked
                          ? 'border-[#1E1E1E] bg-[#1E1E1E] text-white'
                          : 'border-[#D9D9D9] bg-white text-[#1E1E1E]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePlatform(platform)}
                        className="sr-only"
                      />
                      {platform}
                    </label>
                  )
                })}
              </div>
              <p className="text-sm font-normal text-[#757575]">
                可多選，我們會針對所選平台調整語氣與格式。
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <button
              type="submit"
              disabled={
                loading ||
                !inputText.trim() ||
                !usage.hasSubscription ||
                isQuotaDepleted ||
                selectedPlatforms.length === 0
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#2C2C2C] px-6 py-3 text-base font-normal text-white transition-all duration-200 hover:bg-[#1E1E1E] hover:scale-[1.02] active:scale-[0.98] active:bg-[#0F0F0F] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100 disabled:active:scale-100"
            >
              {loading && (
                <span
                  className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  aria-hidden="true"
                />
              )}
              {loading ? '改寫中…' : '開始改寫'}
            </button>
            <p className="text-sm font-normal text-[#757575]">
              我們會依據所選平台調整語氣、格式與行動呼籲，保持原始資訊正確。
            </p>
          </div>
          {error && (
            <div className="rounded-lg border border-[#D9D9D9] bg-[#F5F5F5] px-4 py-3 text-sm font-normal text-[#1E1E1E]">
              {error}
            </div>
          )}
        </form>

        <div className="flex h-full flex-col gap-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#757575]">
            改寫結果
          </h2>
          
          {outputs.length === 0 ? (
            <div className="flex-1 rounded-lg border border-[#D9D9D9] bg-[#F5F5F5] px-5 py-4">
              <p className="text-base font-normal text-[#757575]">
                改寫後的文字會在此顯示，每個平台會有獨立的輸出結果。
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {outputs.map((output) => (
                <div
                  key={output.platform}
                  className="rounded-lg border border-[#D9D9D9] bg-[#F5F5F5] p-4"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#1E1E1E]">
                      {output.platform}
                    </span>
                    <div className="flex items-center gap-2">
                      {copiedPlatform === output.platform && (
                        <span className="text-xs font-normal text-[#757575]">已複製</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(output.platform, output.optimizedContent)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#767676] bg-[#E3E3E3] px-3 py-1.5 text-xs font-normal text-[#1E1E1E] transition-all duration-200 hover:bg-[#D9D9D9] hover:scale-[1.05] active:scale-[0.95] active:bg-[#CCCCCC]"
                      >
                        複製
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-base font-normal leading-[1.6] text-[#1E1E1E]">
                    {output.optimizedContent}
                  </p>
                  {output.flaggedHashtags && output.flaggedHashtags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {output.flaggedHashtags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-[#E3E3E3] px-2 py-1 text-xs text-[#757575]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

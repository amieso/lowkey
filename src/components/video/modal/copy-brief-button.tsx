'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, AlertCircle } from 'lucide-react'
import type { VideoEnrichment } from '@/types/enrichment'
import type { Chapter, Video } from '@/types/video'
import { videoBrief } from '@/lib/video-brief'

interface CopyBriefButtonProps {
  video: Video
  chapters: Chapter[]
  mobile?: boolean
}

export function CopyBriefButton({ video, chapters, mobile }: CopyBriefButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [details, setDetails] = useState<Record<string, VideoEnrichment>>()

  // Load only when the player opens. Safari needs the clipboard write to
  // happen directly in the click handler, without waiting for a network call.
  useEffect(() => {
    import('@/data/enrichment.json')
      .then(data => setDetails(data.default as Record<string, VideoEnrichment>))
      .catch(() => setDetails({}))
  }, [])

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 2500)
    return () => clearTimeout(timer)
  }, [status])

  const Icon = status === 'copied' ? Check : status === 'failed' ? AlertCircle : Copy
  const label = status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : 'Copy brief'

  return (
    <button
      type="button"
      title="Copy video context, timeline and draft prompt"
      disabled={!details}
      onClick={async event => {
        event.stopPropagation()
        try {
          await navigator.clipboard.writeText(videoBrief(video, chapters, details?.[video.id]))
          setStatus('copied')
        } catch {
          setStatus('failed')
        }
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-medium text-white transition-colors disabled:opacity-50 ${
        mobile ? 'h-9 w-28 bg-white/10 active:bg-white/20' : 'h-7 w-28 hover:bg-white/[0.12]'
      }`}
    >
      <Icon aria-hidden="true" size={14} />
      <span aria-live="polite">{label}</span>
    </button>
  )
}

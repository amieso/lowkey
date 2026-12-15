import hooksData from '@/data/hooks.json'
import { getChaptersForVideo } from '@/data/chapters'
import { videos } from '@/data/videos'
import { videoPath } from '@/lib/utils'

// The first seconds of each video, labelled by a model pass over 4fps frames
// of the opening 10s (scripts/hooks.mjs → src/data/hooks.json).
export const HOOK_TYPES = {
  'product-first': 'Product first',
  'bold-claim': 'Bold claim',
  story: 'Story',
  problem: 'Problem',
  'title-card': 'Title card',
  tease: 'Tease',
  montage: 'Montage',
} as const

export type HookType = keyof typeof HOOK_TYPES

interface HookLabel {
  hookType: HookType
  shownAt: number | null // first frame the product itself is visible, within 10s
  namedAt: number | null // first time the product or company is named, within 10s
  opening: string
  line: string | null
}

export interface Hook extends HookLabel {
  id: string
  title: string
  company: string
  href: string
  playbackId: string
  aspectRatio: string
  publishedDate: string
  // shownAt, or past 10s the first product chapter. Null if it never shows.
  revealAt: number | null
}

const labels = hooksData as Record<string, HookLabel>

export const hooks: Hook[] = videos.flatMap((video) => {
  const label = labels[video.id]
  const playbackId = video.videoUrl.match(/stream\.mux\.com\/([A-Za-z0-9]+)/)?.[1]
  if (!label || !playbackId) return []
  const chapter = getChaptersForVideo(video.id)
    .find((c) => c.beat === 'solution' || c.beat === 'in-action')
  return [{
    ...label,
    id: video.id,
    title: video.title,
    company: video.company,
    href: videoPath(video),
    playbackId,
    aspectRatio: video.aspectRatio,
    publishedDate: video.publishedDate,
    revealAt: label.shownAt ?? (chapter && chapter.startTime >= 10 ? chapter.startTime : null),
  }]
})

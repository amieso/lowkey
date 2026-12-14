import type { StyleTag, VideoEnrichment } from '@/types/enrichment'
import type { Chapter, ChapterBeat, Video } from '@/types/video'
import { PRODUCTION_URL } from './site'
import { formatDuration, videoPath } from './utils'

const beats: Record<ChapterBeat, string> = {
  hook: 'Hook',
  problem: 'Problem',
  solution: 'Solution',
  'in-action': 'Demo',
  proof: 'Proof',
  cta: 'Call to action',
}

const directions: Record<StyleTag, string> = {
  'talking-head': 'Have a presenter speak directly to camera.',
  'screen-recording': 'Record a real workflow and hold on the result long enough to read it.',
  'product-ui': 'Frame the interface tightly around the control being used.',
  'motion-graphics': 'Use motion graphics to connect each action to its outcome.',
  '3d-render': 'Use a slow camera move to reveal the form of the 3D model.',
  'live-action': 'Show the product in use in a real setting.',
  'kinetic-typography': 'Animate short phrases in sync with the edit.',
  animation: 'Carry one animated character or motif through the scenes.',
  cinematic: 'Use cinematic lighting and alternate establishing shots with close-ups.',
  'mixed-media': 'Match shapes or movements across different media to bridge cuts.',
}

export function videoBrief(video: Video, chapters: Chapter[], details?: VideoEnrichment) {
  const timeline = chapters.map((chapter, i) => {
    const end = chapters[i + 1]?.startTime ?? video.duration
    const range = `${formatDuration(chapter.startTime)}–${formatDuration(end)}`
    const role = chapter.beat ? `${beats[chapter.beat]} · ` : ''
    const caption = details?.onScreenText.find(t => t.time >= chapter.startTime && t.time < end)
    return [
      `${range}  ${role}${chapter.title}`,
      caption && `  On screen at ${formatDuration(caption.time)} — “${caption.text}”`,
    ].filter(Boolean).join('\n')
  })


  const shot = details?.pacing.avgShotSeconds
  const prompt = [
    `Storyboard an original ${video.duration}-second launch video (${video.aspectRatio}) for [product] that shows [audience] how to [main benefit].`,
    chapters.length && 'Follow the timing and narrative role of each section above. Replace the scenes, branding and wording with examples from our product.',
    details?.styleTags.map(tag => directions[tag]).join(' '),
    shot && `Aim for roughly ${shot} seconds per shot on average.`,
    details && !details.audio.hasSpeech && 'Make the story clear without dialogue or narration.',
    'For each time range, specify the framing, action, transition, exact on-screen copy and sound cues. Use only verified claims. Leave placeholders for missing evidence.',
  ].filter(Boolean).join(' ')

  return [
    `${video.title} — ${video.company}\n${PRODUCTION_URL}${videoPath(video)}\n${formatDuration(video.duration)} · ${video.aspectRatio}`,
    video.description,
    details?.visualSummary,
    details?.palette.length && `Dominant colors · ${details.palette.join(' ')}`,
    timeline.length && `Timeline\n${timeline.join('\n')}`,
    `Draft prompt\n${prompt}`,
  ].filter(Boolean).join('\n\n')
}

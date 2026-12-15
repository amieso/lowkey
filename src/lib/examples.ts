import enrichment from '@/data/enrichment.json'
import { getChaptersForVideo } from '@/data/chapters'
import { videos, videoPath } from '@/data/videos'
import type { VideoEnrichment } from '@/types/enrichment'

const details = enrichment as Record<string, VideoEnrichment>
export const examples = videos.filter(video => video.videoUrl).map(video => {
  const chapters = getChaptersForVideo(video.id)
  return {
    video,
    chapters,
    demo: chapters.find(chapter => chapter.beat === 'in-action'),
    details: details[video.id],
  }
}).sort((a, b) => b.video.publishedDate.localeCompare(a.video.publishedDate))

// Hand-picked by product and workflow. Style tags alone can't distinguish SaaS.
const saas = new Set([
  '/lovable/launch', '/lightfield/announcement', '/linear/diffs', '/framer/agents',
  '/notion/think-together', '/figma/motion', '/attio/ask-attio', '/replit/design',
  '/monaco/general-availability', '/granola/notes-for-agents', '/paper/remote-mcp', '/arcade/3-0',
])

export const collections = [
  {
    slug: 'saas-launch-videos',
    title: 'SaaS launch video examples',
    description: 'See how software teams turn a workflow into a launch story. Compare the time Lovable spends setting up a challenge with the way Paper opens on a redesign request in Slack.',
    items: examples.filter(({ video }) => saas.has(videoPath(video))),
  },
  {
    slug: 'product-demos',
    title: 'Product demo video examples',
    description: 'Watch launches that show the product in action within ten seconds. Compare what each team leaves out of the setup so the first click makes sense.',
    items: examples.filter(({ demo }) => demo && demo.startTime <= 10),
  },
  {
    slug: 'feature-announcements',
    title: 'Feature announcement video examples',
    description: 'How do you introduce one change to a product people already know? Look for the moment each video switches from the old workflow to the new one.',
    items: examples.filter(({ details }) => details?.launchType === 'feature-release'),
  },
  {
    slug: 'funding-announcements',
    title: 'Funding announcement video examples',
    description: 'Compare how startups reveal a funding round. Watch where the number appears, who delivers it and how the team shows what the money will help build.',
    items: examples.filter(({ details }) => details?.launchType === 'funding'),
  },
  {
    slug: 'motion-graphics',
    title: 'Motion graphics launch video examples',
    description: 'Study how teams use animated type, diagrams and interface transitions to explain a product. Try watching the opening on mute to see which ideas come through visually.',
    items: examples.filter(({ details }) => details?.styleTags.includes('motion-graphics')),
  },
]

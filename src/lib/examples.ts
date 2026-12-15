import enrichment from '@/data/enrichment.json'
import { getChaptersForVideo } from '@/data/chapters'
import { videos, videoPath } from '@/data/videos'
import type { StyleTag, VideoEnrichment } from '@/types/enrichment'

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

function picked(...ids: number[]) {
  return examples.filter(({ video }) => ids.includes(Number(video.id)))
}

function tagged(tag: StyleTag) {
  return examples.filter(({ details }) => details?.styleTags.includes(tag))
}

export const collections = [
  {
    group: 'Industry', slug: 'ai', title: 'AI launch video examples',
    description: 'Compare a model announcement with a working assistant. Watch for the input, the wait and the result. Which cuts make it hard to tell what the model actually did?',
    items: picked(3, 8, 20, 24, 40, 47, 53, 55, 62, 73, 74, 79, 101, 104, 108, 110, 113, 121, 122),
  },
  {
    group: 'Industry', slug: 'developer-tools', title: 'Developer tool launch video examples',
    description: 'Follow a change from prompt to code review. Pause at the first command or diff and check whether you can read what changed before the camera moves.',
    items: picked(1, 18, 23, 36, 46, 54, 57, 63, 80, 83, 89, 93, 95, 121),
  },
  {
    group: 'Industry', slug: 'design-tools', title: 'Design tool launch video examples',
    description: 'Compare how editors show precision. Figma zooms into easing curves while Paper shows an edit arriving from another app. Look for a clear view of the finished design.',
    items: picked(22, 27, 43, 51, 57, 87, 90, 114, 123),
  },
  {
    group: 'Industry', slug: 'consumer-hardware', title: 'Consumer hardware launch video examples',
    description: 'Look for the first shot that establishes scale. A hand, a pocket or a familiar desk can tell you more about the size of a device than a floating render.',
    items: picked(34, 49, 70, 72, 81, 82),
  },
  {
    group: 'Industry', slug: 'sales-and-marketing', title: 'Sales and marketing software launch video examples',
    description: 'Compare three ways to sell a workflow. Lightfield dramatizes a lost deal, Monaco follows the pipeline and Arcade shows a marketer finishing a video.',
    items: picked(2, 7, 13, 14, 15, 16, 52, 71, 80, 124),
  },
  {
    group: 'Industry', slug: 'productivity', title: 'Productivity app launch video examples',
    description: 'What does saved time look like on screen? Follow a meeting, a calendar change or a handoff and count how many manual steps disappear.',
    items: picked(12, 21, 24, 30, 41, 45, 48, 50, 61, 68, 110, 119),
  },
  {
    group: 'Industry', slug: 'creative-ai', title: 'Generative media launch video examples',
    description: 'Study image, video and audio launches side by side. Look for a repeated subject or prompt that makes the change in output easy to judge.',
    items: picked(20, 29, 75, 88, 101, 103, 108, 122, 124),
  },
  {
    group: 'Visual style', slug: 'cinematic', title: 'Cinematic launch video examples',
    description: 'Watch how lighting, framing and a recurring character set up the product reveal. Look for the first shot that connects the world of the film to a real use case.',
    items: tagged('cinematic'),
  },
  {
    group: 'Visual style', slug: '3d', title: '3D product launch video examples',
    description: 'Track one surface as the camera moves. Compare the way a hardware render reveals material and scale with the way software teams pull interface layers apart.',
    items: tagged('3d-render'),
  },
  {
    group: 'Visual style', slug: 'kinetic-typography', title: 'Kinetic typography launch video examples',
    description: 'Play these openings without sound. Notice which words stay still long enough to read, which move with the beat and when the type gives way to the product.',
    items: tagged('kinetic-typography'),
  },
  {
    group: 'Visual style', slug: 'live-action', title: 'Live action launch video examples',
    description: 'Watch for the cut from a person to a screen. A glance, a gesture or a spoken question can give the viewer a reason to follow the next click.',
    items: tagged('live-action'),
  },
  {
    group: 'Visual style', slug: 'mixed-media', title: 'Mixed media launch video examples',
    description: 'Study the transitions between footage, stills, text and UI. Find the color, sound or shape that carries the idea across a change of medium.',
    items: tagged('mixed-media'),
  },
  {
    group: 'Visual style', slug: 'animation', title: 'Animated launch video examples',
    description: 'See how characters and illustrated worlds make an abstract feature tangible. Compare the physical actions in Apple’s chip reveal with the character work in Town.',
    items: tagged('animation'),
  },
  {
    group: 'Creative technique', slug: 'founder-led', title: 'Founder-led launch video examples',
    description: 'These founders take the lead on camera. Listen for the handoff from personal experience to a claim you can check in the demo.',
    items: picked(1, 12, 15, 26, 34, 41, 71, 81, 83, 124),
  },
  {
    group: 'Creative technique', slug: 'screen-recordings', title: 'Screen recording launch video examples',
    description: 'Look for the cursor before each cut. See how a crop can keep an action legible and how long each team holds on the result before moving on.',
    items: tagged('screen-recording'),
  },
  {
    group: 'Creative technique', slug: 'storytelling', title: 'Storytelling launch video examples',
    description: 'These films put a character in a situation first. Identify what they want, what goes wrong and the exact moment the product changes the outcome.',
    items: picked(2, 4, 5, 9, 26, 27, 28, 30, 72, 124),
  },
  {
    group: 'Creative technique', slug: 'product-ui', title: 'Product UI launch video examples',
    description: 'Follow the interface through each edit. Look at what the designers remove from a busy screen and which controls stay in place to keep you oriented.',
    items: tagged('product-ui'),
  },
  {
    group: 'Industry', slug: 'saas-launch-videos',
    title: 'SaaS launch video examples',
    description: 'See how software teams turn a workflow into a launch story. Compare the time Lovable spends setting up a challenge with the way Paper opens on a redesign request in Slack.',
    items: examples.filter(({ video }) => saas.has(videoPath(video))),
  },
  {
    group: 'Creative technique', slug: 'product-demos',
    title: 'Product demo video examples',
    description: 'Watch launches that show the product in action within ten seconds. Compare what each team leaves out of the setup so the first click makes sense.',
    items: examples.filter(({ demo }) => demo && demo.startTime <= 10),
  },
  {
    group: 'Announcement', slug: 'feature-announcements',
    title: 'Feature announcement video examples',
    description: 'How do you introduce one change to a product people already know? Look for the moment each video switches from the old workflow to the new one.',
    items: examples.filter(({ details }) => details?.launchType === 'feature-release'),
  },
  {
    group: 'Announcement', slug: 'funding-announcements',
    title: 'Funding announcement video examples',
    description: 'Compare how startups reveal a funding round. Watch where the number appears, who delivers it and how the team shows what the money will help build.',
    items: examples.filter(({ details }) => details?.launchType === 'funding'),
  },
  {
    group: 'Visual style', slug: 'motion-graphics',
    title: 'Motion graphics launch video examples',
    description: 'Study how teams use animated type, diagrams and interface transitions to explain a product. Try watching the opening on mute to see which ideas come through visually.',
    items: examples.filter(({ details }) => details?.styleTags.includes('motion-graphics')),
  },
]

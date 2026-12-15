import { examples } from './examples'
import { getMetrics } from './metrics'

type Step = [heading: string, text: string, videoId: number, second: number]
type Guide = {
  slug: string
  title: string
  intro: string
  steps: Step[]
  takeaway: string
  related: string[]
}

const lengths = examples.map(x => x.video.duration).sort((a, b) => a - b)
const median = (lengths[Math.floor(lengths.length / 2)] + lengths[Math.floor((lengths.length - 1) / 2)]) / 2
const ranked = examples.flatMap(({ video, demo, chapters }) => {
  const metrics = getMetrics(video.sourceUrl)
  return metrics?.impressions ? [{ video, demo, chapters, metrics }] : []
}).sort((a, b) => b.metrics.impressions - a.metrics.impressions)
const top = ranked.slice(0, 10)
const count = (rows: typeof ranked) => rows.filter(row => row.demo && row.demo.startTime <= 10).length

// One editorial label per opening, based on the first chapter and visual summary.
const openings = [
  { label: 'A scene or character', ids: [2, 4, 5, 9, 17, 19, 26, 27, 28, 29, 30] },
  { label: 'The product or its benefit', ids: [3, 7, 8, 12, 15, 18, 20, 21, 22, 23, 24] },
  { label: 'A question, problem or point of view', ids: [6, 11, 13, 14, 16, 25] },
  { label: 'A funding milestone', ids: [1, 10] },
]

export const guides: Guide[] = [
  {
    slug: 'how-to-make-a-launch-video',
    title: 'How to make a product launch video',
    intro: 'Start with one task a viewer can recognize. Write the last shot first, then work backward to the smallest amount of setup that makes the result feel earned.',
    steps: [
      ['Write the result in one sentence', 'Try “A designer asks for a mobile layout in Slack and sees the storefront change.” That sentence gives you the person, the action and the final frame. Paper fits all three into its opening sequence.', 123, 0],
      ['Storyboard the obstacle', 'Sketch the result someone gets today. Arcade shows a dark-mode clip with the wrong branding. Now the viewer has a specific flaw to look for when the new workflow runs.', 124, 16],
      ['Record a continuous pass', 'Capture the task from input to output before cutting anything. Keep the click that causes the result. Linear lets the viewer follow a review through a single moving view of the interface.', 18, 7],
      ['Give the viewer one next step', 'Choose the action someone can take today. Leave the product name and destination on screen long enough to read aloud. Watch how Atlas moves from a shopping demo to a download invitation.', 3, 86],
    ],
    takeaway: 'Show the rough cut to someone unfamiliar with the product. Ask what changed, who it helps and what they would do next. Recut the first moment they cannot explain.',
    related: ['storytelling', 'product-demos', 'saas-launch-videos'],
  },
  {
    slug: 'how-to-record-a-product-demo',
    title: 'How to record a product demo for a launch video',
    intro: 'Build a short recording around one visible change. The viewer should be able to follow the cursor from the first input to the finished result on a phone.',
    steps: [
      ['Prepare a believable starting state', 'Use a demo account with fictional data, hide notifications and clear unrelated tabs. In ChatGPT Work, a concrete brief gives the generated deck a purpose. Set up an equally specific input before recording.', 50, 10],
      ['Frame the smallest useful area', 'Crop around the control and the object it changes. Figma pairs a close view of easing curves with the movement they produce. Record a wide take as well so you can restore context if the close-up feels disorienting.', 51, 10],
      ['Cut around the action', 'Hold the pointer still for a beat before clicking. Remove dead time between tasks, preserve the response to each click and label any substantial speed-up. Compare the edit and export sequence in Arcade.', 124, 78],
    ],
    takeaway: 'Play the export at phone width with sound off. If a viewer has to pause to read a label, increase the zoom or replace the label with a short caption.',
    related: ['screen-recordings', 'product-ui', 'design-tools'],
  },
  {
    slug: 'how-to-script-a-founder-video',
    title: 'How to script a founder-led launch video',
    intro: 'Give the founder three lines to deliver in their own words. Describe something you noticed, explain the decision you made and set a challenge the product can answer.',
    steps: [
      ['Record a personal observation', 'Ask the founder what they disagree with in their industry. Amie opens with a personal view of calendars. Record the answer as a conversation, then keep the sentence with the clearest opinion.', 41, 0],
      ['Turn the claim into a test', 'Lovable names the app its agent will try to build. Replace “we make it easy” with a line like “Let’s build a signing flow from a blank project.” Cut to the blank project as the sentence ends.', 1, 11],
      ['Hand the story to the screen', 'Monaco switches from a pitch to a sales pipeline. Record the voice track over a rough screen capture so descriptions arrive as the relevant controls appear. Cut any line that only reads the labels.', 71, 31],
    ],
    takeaway: 'Make two cuts with the same demo. Open one on the founder and the other on the task. Ask viewers which version makes the reason for building the product clearer.',
    related: ['founder-led', 'screen-recordings'],
  },
  {
    slug: 'how-to-use-kinetic-typography',
    title: 'How to use kinetic typography in a launch video',
    intro: 'Write a sequence of short cards before animating. Give each card one job, such as asking a question, naming an input or revealing a result.',
    steps: [
      ['Open with a question someone would type', 'Attio starts with a sales question inside the product. Put the first line where the user would actually encounter it, then carry its type treatment into the next shot.', 52, 0],
      ['Animate only the changing words', 'Keep a common baseline as examples cycle through. In the Attio sequence, the list of sources builds up the idea of context. Test the edit at half speed to spot jumps in alignment.', 52, 8],
      ['Return to an action', 'After a run of benefit cards, let the interface answer the copy. Watch Atlas assist across tabs. Pause the text animation while the viewer follows the cursor.', 3, 32],
    ],
    takeaway: 'Export a silent draft. Ask someone to read it aloud at normal speed and mark any frame where the next card arrives before they finish.',
    related: ['kinetic-typography', 'motion-graphics', 'mixed-media'],
  },
  {
    slug: 'what-makes-a-good-launch-video',
    title: 'What makes a good product launch video?',
    intro: 'A strong launch video makes a promise the viewer can check. The opening sets an expectation, the demo delivers observable evidence and the ending gives the viewer somewhere to go.',
    steps: [
      ['A reason to care', 'A lost pitch gives Lightfield a concrete problem. Watch the opening, pause before the software appears and try to name what a better outcome would look like. If several answers fit, narrow the setup.', 2, 0],
      ['Proof you can see', 'Arcade brings the brand kit into the edit. The colors and logo give the viewer a way to compare this result with the earlier off-brand version. Choose a detail that can survive both shots.', 124, 62],
      ['An ending that follows from the demo', 'Amie ends with a download prompt after showing scheduling and meeting tasks. Use a single verb that matches availability. A product in private beta needs a different ending from one people can install immediately.', 12, 42],
    ],
    takeaway: 'Score the rough cut with three questions. Can a viewer describe the problem, point to evidence on screen and repeat the next step? Fix the first missing answer.',
    related: ['storytelling', 'feature-announcements', 'product-demos'],
  },
  {
    slug: 'launch-video-length',
    title: 'How long should a startup launch video be?',
    intro: `The median runtime across ${lengths.length} videos in Lowkey’s curated library is ${median} seconds. ${lengths.filter(n => n <= 60).length} run a minute or less. The library includes established companies too, so treat this as a reference for editing, not a startup performance target.`,
    steps: [
      ['Around 30 seconds for a reveal', 'Rex moves from a blinking cursor to a full terminal workspace in 32 seconds. Try a three-shot outline with a detail, a reveal and a closing line. This works when recognition is the main goal.', 95, 9],
      ['Around a minute for a workflow', 'Figma Motion uses several small demonstrations of the same editing idea. Budget an opening, two or three related interactions and one finished project. Cut the interaction that adds the least new information first.', 51, 29],
      ['Over two minutes for a story', 'Lightfield waits until 1:39 to reach the pitch-building sequence. The earlier scenes establish why the pitch matters. If you choose a long setup, make a second cut starting at the task and compare what the audience understands.', 2, 99],
    ],
    takeaway: 'Time the shortest cut that still explains the result. Save secondary workflows for separate clips. The median above uses full playable runtimes, with each video counted once.',
    related: ['product-demos', 'cinematic'],
  },
  {
    slug: 'founder-video-openings',
    title: 'How do founders open their launch videos?',
    intro: 'Founders in this collection use three very different first lines. Choose yours based on what a viewer needs to believe before they will give the demo a chance.',
    steps: [
      ['Lead with news', 'Lovable opens with a funding milestone and pivots to a build challenge eleven seconds in. Try this when the announcement itself will attract the right audience. Have the next sentence ready to explain what customers get.', 1, 0],
      ['Lead with a belief', 'Amie treats a calendar as an expression of personal priorities. This gives a familiar tool a new frame. Try completing “Most people use this for ___, but what I care about is ___.”', 41, 0],
      ['Lead with a tension', 'Monaco introduces a vision for sales and then questions whether another tool solves it. Name the familiar workaround and let the next scene show where it breaks.', 71, 7],
    ],
    takeaway: 'These are editorial examples. A founder’s commercial success cannot be attributed to an opening line. Test each opening against the same rest of the film.',
    related: ['founder-led', 'funding-announcements'],
  },
  {
    slug: 'launch-video-hooks',
    title: 'What are the most common launch video hooks?',
    intro: 'In a sample of 30 Lowkey videos, scene-led openings and product-led openings tied for first. We classified the first 30 catalog IDs by the main idea in the opening chapter, using the chapter title and visual summary.',
    steps: [
      ['Start inside a scene', 'Lightfield opens on a rejected pitch. Give your character a visible setback, then return to the same situation after the demo. This creates a before-and-after comparison without an explanatory title card.', 2, 0],
      ['Put the product first', 'Atlas introduces the browser immediately and moves to a question within seven seconds. Try this when viewers already know the category and need to see the difference.', 3, 0],
      ['Use a number when it is the news', 'Lovable’s opening names the amount raised. If your number needs a long qualification, lead with the user’s problem and move the figure to a later proof point.', 1, 0],
    ],
    takeaway: 'Each opening received one editorial label, even if it used several devices. This convenience sample describes creative choices and cannot tell us which hook retains more viewers.',
    related: ['storytelling', 'founder-led', 'funding-announcements'],
  },
  {
    slug: 'openai-product-announcements',
    title: 'How does OpenAI announce new products?',
    intro: 'Three OpenAI films offer different ways to introduce an unfamiliar capability. Compare when the product gets a name, when the first task appears and how long the film stays with that task.',
    steps: [
      ['Name the product, then show a question', 'Atlas introduces a browser and moves into asking for help while browsing at seven seconds. The familiar page anchors the new interaction. Try keeping a familiar object visible while introducing a new control.', 3, 7],
      ['Follow one deliverable', 'ChatGPT Work starts with a brief, connects apps and builds a deck. Watch how the same project gives otherwise separate features a shared purpose. Write down what the viewer is waiting to see finished.', 50, 39],
      ['Let an interaction precede the announcement', 'GPT-Live starts with small talk before the announcement at 19 seconds. The conversation gives the audience a sample of the experience before anyone explains the voice technology.', 53, 0],
    ],
    takeaway: 'Use a familiar task for an unfamiliar control, a single deliverable for a suite of features, or a cold open when the interaction itself is the surprise.',
    related: ['ai', 'product-ui', 'productivity'],
  },
  {
    slug: 'most-viewed-launches',
    title: 'What do the most-viewed launch posts on X have in common?',
    intro: `Of the ${ranked.length} launches with recorded X impressions, ${count(top)} of the top ${top.length} show a tagged demo within ten seconds. Across all ${ranked.length} measured posts, ${count(ranked)} do. X counts post impressions, which can include repeat exposure without playback.`,
    steps: top.slice(0, 3).map(({ video, chapters, metrics }): Step => [
      video.title,
      `The post recorded ${metrics.impressions.toLocaleString('en-US')} impressions as of ${metrics.fetchedAt.slice(0, 10)}. The first chapter is “${chapters[0].title}”. ${chapters[1] ? `At ${chapters[1].startTime} seconds, the film shifts to “${chapters[1].title}”.` : ''}`,
      Number(video.id), 0,
    ]),
    takeaway: 'We rank the latest available snapshot for each source post. Audience size, promotion and time since publishing vary. The comparison cannot establish why a post spread or how much of the video people watched.',
    related: ['product-demos', 'live-action'],
  },
]

export function guideRows(slug: string): [string, string][] {
  if (slug === 'launch-video-hooks') return openings.map(o => [o.label, String(o.ids.length)])
  if (slug === 'most-viewed-launches') return [
    ['First demo within ten seconds', String(count(top))],
    ['Includes a proof chapter', String(top.filter(x => x.chapters.some(c => c.beat === 'proof')).length)],
    ['Runs one minute or less', String(top.filter(x => x.video.duration <= 60).length)],
  ].map(([label, value]) => [label, value + ' / ' + top.length])
  return []
}

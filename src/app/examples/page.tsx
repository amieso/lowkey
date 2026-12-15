import { examples } from '@/lib/examples'
import { formatDuration, videoPath } from '@/lib/utils'

const title = 'Product launch video examples by demo timing'
const description = 'How soon should you show the product? Compare launch videos by time to first demo and jump straight to each example.'
export const metadata = {
  title, description, alternates: { canonical: '/examples' },
  openGraph: { title, description, url: '/examples', images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
}

export default function ExamplesPage() {
  const demos = examples.flatMap(({ video, demo }) => demo ? [{ video, demo }] : [])
    .sort((a, b) => a.demo.startTime - b.demo.startTime)
  const middle = Math.floor(demos.length / 2)
  const median = (demos[middle].demo.startTime + demos[Math.floor((demos.length - 1) / 2)].demo.startTime) / 2
  const early = demos.filter(({ demo }) => demo.startTime <= 10).length

  return (
    <>
      <h1 className="max-w-3xl text-3xl tracking-tight md:text-5xl">How soon do launch videos show the product?</h1>
      <p className="mt-6 max-w-2xl leading-relaxed text-muted">
        Across {demos.length} launch videos, the median first demo starts at <strong className="text-white">{median} seconds</strong>.
        {' '}<a className="text-white underline underline-offset-4" href="/examples/product-demos">{early} videos</a> get there in ten seconds or less.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
        We timed the first chapter tagged as product in action in each Lowkey video with a demo.
        A logo or a mention alone doesn’t count. This measures timing in our collection, not which opening performs best.
      </p>
      <h2 className="mt-12 mb-4 text-xl tracking-tight">Product launch video examples</h2>
      <ol>
        {demos.map(({ video, demo }) => (
          <li key={video.id} className="border-t border-white/10">
            <a href={`${videoPath(video)}?t=${demo.startTime}`}
              className="grid grid-cols-[4rem_1fr] items-center gap-x-3 py-4 text-sm hover:bg-white/5 sm:grid-cols-[5rem_1fr_1fr]">
              <span className="row-span-2 font-mono text-xs sm:row-span-1">{formatDuration(demo.startTime)} ↗</span>
              <span>{video.title}</span>
              <span className="text-muted">{demo.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  )
}

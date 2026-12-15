import { HookWall } from '@/components/hook-library/hook-wall'
import { hooks } from '@/lib/hook-library'

const title = 'Launch video hook library'
const description = 'The first five seconds of every launch video on Lowkey, playing in sync. Compare the openings and see how fast each one shows the product.'
export const metadata = {
  title, description, alternates: { canonical: '/hooks' },
  openGraph: { title, description, url: '/hooks', images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
}

export default function HooksPage() {
  const reveals = hooks.flatMap((h) => h.shownAt === null ? [] : [h.shownAt]).sort((a, b) => a - b)
  const inFive = reveals.filter((t) => t < 5).length
  const firstSecond = reveals.filter((t) => t < 1).length

  return (
    <>
      <h1 className="max-w-3xl text-3xl tracking-tight md:text-5xl">Hook library</h1>
      <p className="mt-6 max-w-2xl leading-relaxed text-muted">
        The first five seconds of {hooks.length} launch videos, playing on one clock.
        {' '}<strong className="text-white">{inFive}</strong> of them show the product inside that window,
        {' '}{firstSecond} within the first second. Pause or scrub to compare every opening at the same moment.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
        The warm part of each bar starts at the first frame where the product itself is on screen: its interface,
        the device or what it makes. A logo doesn’t count. The tick marks the first time the product is named.
        Space pauses, the arrow keys step a quarter second.
      </p>
      <div className="mt-10">
        <HookWall hooks={hooks} />
      </div>
    </>
  )
}

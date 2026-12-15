import { guides } from '@/lib/guides'
import { examples } from '@/lib/examples'
import { sizedThumbnail } from '@/lib/utils'

const title = 'Product launch video guides'
const description = 'Learn how to plan, record and edit a launch video with timestamped examples and original research from Lowkey.'
export const metadata = {
  title, description, alternates: { canonical: '/guides' },
  openGraph: { title, description, url: '/guides', images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
}

export default function GuidesPage() {
  return (
    <>
      <h1 className="text-3xl tracking-tight md:text-5xl">{title}</h1>
      <p className="mt-4 max-w-xl leading-relaxed text-muted">{description}</p>
      {['How-to guides', 'Launch video questions'].map((section, index) => (
        <section key={section} className="mt-12">
          <h2 className="mb-5 text-xl tracking-tight">{section}</h2>
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {guides.filter(g => g.slug.startsWith('how-to-') === (index === 0)).map(guide => {
              const cover = examples.find(x => x.video.id === String(guide.steps[0]?.[2]))
              return (
                <a key={guide.slug} href={`/guides/${guide.slug}`} className="group">
                  <img alt="" src={cover ? sizedThumbnail(cover.video.thumbnailUrl, 720) : '/og.png'}
                    className="mb-4 aspect-video w-full rounded-xl bg-white/5 object-contain group-hover:opacity-80" />
                  <h3 className="text-lg tracking-tight group-hover:underline">{guide.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{guide.intro}</p>
                </a>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}

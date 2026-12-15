import { guides } from '@/lib/guides'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { collections } from '@/lib/examples'
import { formatDuration, sizedThumbnail, videoPath } from '@/lib/utils'

export const dynamicParams = false
export const generateStaticParams = () => collections.map(({ slug }) => ({ collection: slug }))
type Props = { params: Promise<{ collection: string }> }

async function getCollection({ params }: Props) {
  const { collection } = await params
  return collections.find(c => c.slug === collection) ?? notFound()
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title, description, items, slug } = await getCollection(props)
  const url = '/examples/' + slug
  const name = `${items.length} ${title}`
  return {
    title: name, description, alternates: { canonical: url },
    openGraph: { title: name, description, url, images: [items[0].video.thumbnailUrl] },
    twitter: { card: 'summary_large_image', title: name, description, images: [items[0].video.thumbnailUrl] },
  }
}

export default async function CollectionPage(props: Props) {
  const { title, description, items, slug } = await getCollection(props)
  const guide = guides.find(g => g.related.includes(slug)) ?? guides[0]
  return (
    <>
      <h1 className="text-3xl tracking-tight md:text-5xl">{title}</h1>
      <p className="mt-5 max-w-xl leading-relaxed text-muted">{description}</p>
      <a href={`/guides/${guide.slug}`} className="mt-4 inline-block text-sm hover:underline">{guide.title} ↗</a>
      <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ video, details, demo }) => (
          <article key={video.id}>
            <a href={videoPath(video)} className="group block">
              <div className="relative overflow-hidden rounded-xl bg-white/5">
                <img loading="lazy" src={sizedThumbnail(video.thumbnailUrl, 720)} alt=""
                  className="aspect-video w-full object-contain transition-opacity group-hover:opacity-80" />
                <span className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-1 font-mono text-xs">{formatDuration(video.duration)}</span>
              </div>
              <h2 className="mt-4 text-base tracking-tight group-hover:underline">{video.title}</h2>
            </a>
            <a href={`/${video.companySlug}`} className="text-xs text-muted hover:text-white">{video.company}</a>
            <p className="mt-3 text-sm leading-relaxed text-muted">{details?.visualSummary || video.description}</p>
            {demo && <a className="mt-3 inline-block text-sm hover:underline" href={`${videoPath(video)}?t=${demo.startTime}`}>
              Watch the demo at {formatDuration(demo.startTime)} ↗
            </a>}
          </article>
        ))}
      </div>
    </>
  )
}

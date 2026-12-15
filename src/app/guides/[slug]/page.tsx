import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { guides, guideRows } from '@/lib/guides'
import { collections, examples } from '@/lib/examples'
import { formatDuration, sizedThumbnail, videoPath } from '@/lib/utils'

export const dynamicParams = false
export const generateStaticParams = () => guides.map(({ slug }) => ({ slug }))
type Props = { params: Promise<{ slug: string }> }

async function getGuide({ params }: Props) {
  const { slug } = await params
  return guides.find(g => g.slug === slug) ?? notFound()
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title, intro, slug, steps } = await getGuide(props)
  const url = '/guides/' + slug
  const description = intro.split(/(?<=\.) /)[0]
  const images = [examples.find(x => x.video.id === String(steps[0]?.[2]))?.video.thumbnailUrl ?? '/og.png']
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: 'article', title, description, url, images },
    twitter: { card: 'summary_large_image', title, description, images },
  }
}

export default async function GuidePage(props: Props) {
  const { title, intro, slug, steps, takeaway, related } = await getGuide(props)
  const rows = guideRows(slug)
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-3xl leading-tight tracking-tight md:text-5xl md:leading-tight">{title}</h1>
      <p className="mt-6 text-lg leading-relaxed text-muted">{intro}</p>
      {rows.length > 0 && (
        <dl className="mt-8 rounded-xl bg-white/5 px-5 py-2">
          {rows.map(([name, value]) => (
            <div className="flex items-center justify-between gap-4 border-b border-white/10 py-3 last:border-0" key={name}>
              <dt className="text-sm">{name}</dt>
              <dd className="shrink-0 font-mono text-sm">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {steps.map(([heading, text, id, time]) => {
        const video = examples.find(x => x.video.id === String(id))?.video
        if (!video || time >= video.duration) throw new Error(`Invalid guide reference in ${slug}: ${id} at ${time}`)
        return (
          <section key={heading} className="mt-12">
            <h2 className="text-2xl tracking-tight">{heading}</h2>
            <p className="mt-3 leading-relaxed text-muted">{text}</p>
            <a href={`${videoPath(video)}?t=${time}`} className="mt-5 flex items-center gap-4 rounded-xl bg-white/5 p-3 hover:bg-white/10">
              <img src={sizedThumbnail(video.thumbnailUrl, 320)} alt="" loading="lazy"
                className="aspect-video w-24 rounded-md object-cover sm:w-36" />
              <span className="text-sm">{video.title}
                <span className="mt-1 block font-mono text-xs text-muted">Play from {formatDuration(time)} ↗</span>
              </span>
            </a>
          </section>
        )
      })}
      <p className="my-12 border-l-2 border-white/40 pl-5 leading-relaxed">{takeaway}</p>
      <h2 className="mb-4 text-xl">Related examples</h2>
      {collections.filter(c => related.includes(c.slug)).map(c => (
        <a className="block border-t border-white/10 py-3 text-sm hover:underline" key={c.slug} href={`/examples/${c.slug}`}>{c.title} ↗</a>
      ))}
    </article>
  )
}

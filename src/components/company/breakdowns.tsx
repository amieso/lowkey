import { examples } from '@/lib/examples'
import { formatDuration, videoPath } from '@/lib/utils'

export function Breakdowns({ company, selected }: { company: string; selected?: string }) {
  const items = examples.filter(({ video }) => video.companySlug === company)
  return (
    <section className="mx-auto mt-16 max-w-3xl">
      <h2 className="mb-5 text-lg tracking-tight">Launch video breakdowns</h2>
      {items.map(({ video, chapters, details }) => (
        <details key={video.id} open={selected ? selected === video.slug : items.length === 1}
          className="border-t border-white/10 py-4">
          <summary className="cursor-pointer text-sm">
            {video.title} <span className="ml-2 font-mono text-xs text-muted">{formatDuration(video.duration)}</span>
          </summary>
          <p className="mt-4 text-sm leading-relaxed text-muted">{details?.visualSummary || video.description}</p>
          <ol className="mt-3">
            {chapters.map(chapter => (
              <li key={chapter.id}>
                <a className="flex items-baseline gap-4 py-2 text-sm hover:underline"
                  href={`${videoPath(video)}?t=${chapter.startTime}`}>
                  <span className="font-mono text-xs text-muted">{formatDuration(chapter.startTime)}</span>
                  {chapter.title}
                </a>
              </li>
            ))}
          </ol>
        </details>
      ))}
      <a href="/examples" className="mt-6 inline-block text-sm text-muted hover:text-foreground">Explore launch video examples ↗</a>
    </section>
  )
}

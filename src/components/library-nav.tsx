import { collections } from '@/lib/examples'

export function LibraryNav() {
  const groups = Array.from(new Set(collections.map(c => c.group)))
  return (
    <nav className="mb-10 flex flex-wrap items-baseline gap-x-6 gap-y-3 text-sm" aria-label="Video library">
      <a href="/hooks" className="hover:underline">Hook library</a>
      <a href="/examples" className="hover:underline">Demo timing</a>
      <a href="/guides" className="hover:underline">Launch video guides</a>
      <details className="group w-full border-y border-white/10 py-4">
        <summary className="cursor-pointer text-muted hover:text-white">Browse examples by industry, style or technique</summary>
        <div className="mt-5 grid grid-cols-2 gap-6 md:grid-cols-4">
          {groups.map(group => (
            <div key={group}>
              <p className="mb-2 text-xs text-muted">{group}</p>
              {collections.filter(c => c.group === group).map(({ slug, title, items }) => (
                <a key={slug} href={`/examples/${slug}`} className="block py-1.5 hover:underline">
                  {title.replace(/( launch)? video examples$/, '')}
                  <span className="ml-2 font-mono text-xs text-muted">{items.length}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </details>
    </nav>
  )
}

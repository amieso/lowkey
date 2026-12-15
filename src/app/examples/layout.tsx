import { Header } from '@/components/layout/header'
import { Footer } from '@/components/layout/footer'
import { collections } from '@/lib/examples'

export default function ExamplesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-5 pt-10 md:px-8 md:pt-16">
        <nav className="mb-10 flex flex-wrap gap-2" aria-label="Launch video examples">
          <a className="rounded-full border border-white/15 px-4 py-2 text-xs hover:bg-white/10" href="/examples">Demo timing</a>
          {collections.map(({ slug, title }) => (
            <a key={slug} href={`/examples/${slug}`} className="rounded-full border border-white/15 px-4 py-2 text-xs hover:bg-white/10">
              {title.replace(/( launch)? video examples$/, '')}
            </a>
          ))}
        </nav>
        {children}
        <a href="/" className="mt-12 inline-block text-sm text-muted hover:text-white">View all launch videos ↗</a>
      </main>
      <Footer />
    </>
  )
}

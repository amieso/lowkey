import { Header } from '@/components/layout/header'
import { Footer } from '@/components/layout/footer'
import { LibraryNav } from '@/components/library-nav'

export function LibraryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-5 pt-10 md:px-8 md:pt-16">
        <LibraryNav />
        {children}
        <a href="/" className="mt-12 inline-block text-sm text-muted hover:text-white">View all launch videos ↗</a>
      </main>
      <Footer />
    </>
  )
}

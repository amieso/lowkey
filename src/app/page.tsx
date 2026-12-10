import { Suspense } from 'react'
import { preconnect } from 'react-dom'
import { Header } from '@/components/layout/header'
import { Footer } from '@/components/layout/footer'
import { HomeContent } from '@/components/home-content'
import { VideoSection } from '@/components/video/video-section'
import { HomePageWrapper } from '@/components/home-page-wrapper'
import { videos } from '@/data/videos'

const MUX_HOSTS = [
  'https://stream.mux.com',
  'https://manifest-oci-us-ashburn-1-vop1.edgemv.mux.com',
  'https://chunk-oci-us-ashburn-1-vop1.edgemv.mux.com',
  'https://manifest-oci-us-phoenix-1-vop1.edgemv.mux.com',
  'https://chunk-oci-us-phoenix-1-vop1.edgemv.mux.com',
]

export default async function HomePage() {
  // Every preview walks three Mux hosts (manifest, playlist, segments) before
  // its first frame. Open those connections while the page is still parsing.
  for (const host of MUX_HOSTS) preconnect(host, { crossOrigin: 'anonymous' })

  // Newest first by publish date (ISO YYYY-MM-DD sorts lexicographically).
  const allVideos = [...videos].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))

  return (
    <HomePageWrapper>
      <div className="min-h-screen bg-background flex flex-col">
        <Header />

        <main className="flex-1">
          <HomeContent />

          <div id="videos">
            <Suspense fallback={<div className="h-96" />}>
              <VideoSection videos={allVideos} />
            </Suspense>
          </div>
        </main>

        <Footer />
      </div>
    </HomePageWrapper>
  )
}

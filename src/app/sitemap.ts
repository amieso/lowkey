import { guides } from '@/lib/guides'
import type { MetadataRoute } from 'next'
import { videos, videoPath } from '@/data/videos'
import { collections } from '@/lib/examples'
import { SITE_URL } from '@/lib/site'

// Next 15 interpolates video fields directly into XML.
function xml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export default function sitemap(): MetadataRoute.Sitemap {
  const playable = videos.filter(video => video.videoUrl)
  const companies = new Set(playable.map(video => video.companySlug))
  const pages = ['/', '/partner', '/hooks', '/examples', '/guides', ...guides.map(g => '/guides/' + g.slug), ...collections.map(c => '/examples/' + c.slug)]
  return [
    ...pages.map(path => ({ url: SITE_URL + path })),
    ...Array.from(companies, slug => ({ url: SITE_URL + '/' + slug })),
    ...playable.map(video => ({
      url: SITE_URL + videoPath(video),
      videos: [{
        title: xml(video.title),
        description: xml(video.description),
        thumbnail_loc: xml(video.thumbnailUrl),
        content_loc: xml(video.videoUrl),
        duration: video.duration,
        publication_date: video.publishedDate,
      }],
    })),
  ]
}

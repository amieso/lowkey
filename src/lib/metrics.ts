import metricsData from '@/data/metrics.json'

export interface TweetMetrics {
  likes: number
  replies: number
  retweets: number
  quotes: number
  bookmarks: number
  impressions: number
  /** Posting account's handle and follower count (today's, not at post time). */
  author?: string
  followers?: number
  fetchedAt: string
}

const metrics = metricsData as Record<string, Partial<TweetMetrics>>

/** Extract the numeric tweet ID from an x.com / twitter.com status URL. */
export function tweetIdFromUrl(url?: string): string | null {
  if (!url) return null
  const match = url.match(/status\/(\d+)/)
  return match ? match[1] : null
}

/** Look up cached X metrics for a video's sourceUrl, or null if none. */
export function getMetrics(sourceUrl?: string): TweetMetrics | null {
  const id = tweetIdFromUrl(sourceUrl)
  if (!id) return null
  const m = metrics[id]
  if (!m) return null
  return {
    likes: m.likes ?? 0,
    replies: m.replies ?? 0,
    retweets: m.retweets ?? 0,
    quotes: m.quotes ?? 0,
    bookmarks: m.bookmarks ?? 0,
    impressions: m.impressions ?? 0,
    author: m.author,
    followers: m.followers,
    fetchedAt: m.fetchedAt ?? '',
  }
}

export interface EngagementRates {
  likeRate: number
  bookmarkRate: number
  replyRate: number
  retweetRate: number
  /** All interactions (likes+replies+retweets+quotes+bookmarks) per impression. */
  engagementRate: number
}

/** Per-impression engagement rates. Null without impression data. */
export function engagementRates(m: TweetMetrics | null): EngagementRates | null {
  if (!m || !m.impressions) return null
  const per = (n: number) => Math.round((n / m.impressions) * 100000) / 100000
  return {
    likeRate: per(m.likes),
    bookmarkRate: per(m.bookmarks),
    replyRate: per(m.replies),
    retweetRate: per(m.retweets),
    engagementRate: per(m.likes + m.replies + m.retweets + m.quotes + m.bookmarks),
  }
}

// Views grow sublinearly with followers (log-log slope ~0.5), so a plain
// views/followers ratio crowns tiny accounts. Instead, fit log(views) against
// log(followers) over the whole catalog and score each post by how far it
// beats the views a typical account of its size gets.
const outlierFit = (() => {
  const points = Object.values(metrics)
    .filter((m) => m.followers && m.impressions)
    .map((m) => [Math.log(m.followers!), Math.log(m.impressions!)])
  if (points.length < 2) return null
  const mx = points.reduce((s, p) => s + p[0], 0) / points.length
  const my = points.reduce((s, p) => s + p[1], 0) / points.length
  let sxy = 0
  let sxx = 0
  for (const [x, y] of points) {
    sxy += (x - mx) * (y - my)
    sxx += (x - mx) ** 2
  }
  if (!sxx) return null
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx }
})()

/**
 * Views relative to what an account with this follower count typically gets:
 * 1 = par, 10 = ten times the expected views. Null without follower data.
 */
export function outlierScore(m: TweetMetrics | null): number | null {
  if (!m || !m.impressions || !m.followers || !outlierFit) return null
  const expected = Math.exp(outlierFit.intercept + outlierFit.slope * Math.log(m.followers))
  return Math.round((m.impressions / expected) * 100) / 100
}

/** Compact human count: 7087 -> "7.1k", 2547681 -> "2.5M". */
export function formatCount(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'k'
  return String(n)
}

// Build-time blur placeholders for grid cards: a ~12px webp of each video's
// thumbnail, inlined as a data URI so a card has its colors before any image
// request lands. Writes src/data/placeholders.json keyed by thumbnail URL (minus
// host). Fetches only what's missing and never fails the build.
//
// It also flags thumbnails Mux renders too flat (`washed`). When a stream
// carries no color-range tag, Mux writes its 16-235 video levels straight into
// the image, so blacks are lifted and whites are grey next to the playing
// video. The card corrects those with a CSS filter.
import fs from 'fs'
import path from 'path'

const VIDEOS_FILE = path.join(process.cwd(), 'src/data/videos.ts')
const OUT_FILE = path.join(process.cwd(), 'src/data/placeholders.json')
const HOST = 'https://image.mux.com/'

// Does the stream's H.264 header (SPS) carry a color-range tag? Reads the first
// segment of the smallest rendition; no ffprobe, since Vercel has none.
async function hasRangeTag(playbackId) {
  const get = (url, init) => fetch(url, { signal: AbortSignal.timeout(15000), ...init })
  const firstUrl = (m3u8) => m3u8.split('\n').filter((l) => l.startsWith('http'))
  const master = await (await get(`https://stream.mux.com/${playbackId}.m3u8`)).text()
  const segments = firstUrl(await (await get(firstUrl(master).at(-1))).text())
  const ts = Buffer.from(await (await get(segments[0], { headers: { Range: 'bytes=0-65535' } })).arrayBuffer())

  // Strip MPEG-TS packet headers, grouping payload by stream.
  const streams = new Map()
  for (let i = 0; i + 188 <= ts.length; i += 188) {
    if (ts[i] !== 0x47) throw new Error('not an MPEG-TS segment')
    const pid = ((ts[i + 1] & 0x1f) << 8) | ts[i + 2]
    const start = i + 4 + (ts[i + 3] & 0x20 ? 1 + ts[i + 4] : 0)
    if (!(ts[i + 3] & 0x10) || start >= i + 188) continue
    if (!streams.has(pid)) streams.set(pid, [])
    streams.get(pid).push(ts.subarray(start, i + 188))
  }
  for (const parts of streams.values()) {
    const data = Buffer.concat(parts)
    for (let i = data.indexOf('000001', 0, 'hex'); i !== -1; i = data.indexOf('000001', i + 3, 'hex')) {
      if ((data[i + 3] & 0x1f) === 7 && data[i + 3] & 0x60) return spsHasRangeTag(data.subarray(i + 4, i + 260))
    }
  }
  throw new Error('no SPS found')
}

function spsHasRangeTag(raw) {
  // Drop emulation-prevention bytes (00 00 03 -> 00 00).
  const bytes = []
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === 3 && raw[i - 1] === 0 && raw[i - 2] === 0) continue
    bytes.push(raw[i])
  }
  let pos = 0
  const u = (n) => {
    let v = 0
    while (n--) v = v * 2 + ((bytes[pos >> 3] >> (7 - (pos++ & 7))) & 1)
    return v
  }
  const ue = () => {
    let zeros = 0
    while (!u(1)) if (++zeros > 31) throw new Error('bad SPS')
    return 2 ** zeros - 1 + u(zeros)
  }
  const profile = u(8)
  u(16) // constraints, level
  ue() // sps id
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) {
    if (ue() === 3) u(1) // chroma format
    ue(), ue(), u(1) // bit depths, transform bypass
    if (u(1)) throw new Error('scaling matrix not supported')
  }
  ue() // max frame num
  const pocType = ue()
  if (pocType === 0) ue()
  else if (pocType === 1) {
    u(1), ue(), ue()
    for (let n = ue(); n > 0; n--) ue()
  }
  ue(), u(1), ue(), ue() // refs, gaps, width, height
  if (!u(1)) u(1) // frame_mbs_only
  u(1)
  if (u(1)) ue(), ue(), ue(), ue() // cropping
  if (!u(1)) return false // no VUI at all
  if (u(1) && u(8) === 255) u(32) // aspect ratio
  if (u(1)) u(1) // overscan
  return u(1) === 1 // video_signal_type_present_flag
}

async function main() {
  const { default: sharp } = await import('sharp')
  let existing = {}
  try {
    existing = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'))
  } catch {}

  const src = fs.readFileSync(VIDEOS_FILE, 'utf8')
  const keys = [...new Set([...src.matchAll(/thumbnailUrl:\s*'https:\/\/image\.mux\.com\/([^']+)'/g)].map((m) => m[1]))]
  const out = {}
  let added = 0
  const queue = [...keys]
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let key = queue.shift(); key; key = queue.shift()) {
        if (existing[key]) continue
        try {
          const res = await fetch(`${HOST}${key}${key.includes('?') ? '&' : '?'}width=64`, {
            signal: AbortSignal.timeout(15000),
          })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          // Untagged is by far the common case, so assume it if unreadable.
          const washed = !(await hasRangeTag(key.split('/')[0]).catch(() => false))
          const tiny = await sharp(Buffer.from(await res.arrayBuffer()))
            .resize({ width: 12 })
            .linear(washed ? 255 / 219 : 1, washed ? (-16 * 255) / 219 : 0)
            .webp({ quality: 40, smartSubsample: false })
            .toBuffer()
          existing[key] = { blur: `data:image/webp;base64,${tiny.toString('base64')}`, washed }
          added++
        } catch (err) {
          console.log(`   • placeholder skipped ${key.slice(0, 12)}…: ${err.message}`)
        }
      }
    }),
  )
  for (const key of keys) if (existing[key]) out[key] = existing[key]
  if (added || Object.keys(existing).length !== Object.keys(out).length) {
    fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 1) + '\n')
  }
  console.log(`🎨 sync-placeholders: ${added} added, ${Object.keys(out).length}/${keys.length} total`)
}

main().catch((err) => console.log(`⚠️  sync-placeholders skipped: ${err.message}`))

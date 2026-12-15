'use client'

import Hls from 'hls.js'
import { useEffect, useRef, useState } from 'react'
import { usePageVisible } from '@/hooks/use-page-visible'
import { HOOK_SECONDS, useHookClock } from './hook-clock'

// The opening seconds of one video, muted, kept in step with the wall's clock.
// Mux instant clipping (?asset_end_time) serves only the opening, so a clip
// is a single short segment per rendition and loops from its own buffer.
export function HookClip({ playbackId, audible }: { playbackId: string; audible: boolean }) {
  const clock = useHookClock()
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const pageVisible = usePageVisible()
  const poster = `https://image.mux.com/${playbackId}/thumbnail.webp?time=0&width=480`

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '300px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const active = near && pageVisible

  useEffect(() => {
    const v = video.current
    if (!v || !active) return
    const src = `https://stream.mux.com/${playbackId}.m3u8?asset_end_time=${HOOK_SECONDS}`
    let hls: Hls | null = null
    if (Hls.isSupported()) {
      hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: HOOK_SECONDS + 1 })
      hls.loadSource(src)
      hls.attachMedia(v)
    } else {
      v.src = src
    }
    const join = () => clock.join(v)
    v.addEventListener('loadeddata', join, { once: true })
    return () => {
      v.removeEventListener('loadeddata', join)
      clock.leave(v)
      v.pause()
      hls?.destroy()
      v.removeAttribute('src')
      v.load()
    }
  }, [active, playbackId, clock])

  useEffect(() => {
    if (video.current) video.current.muted = !audible
  }, [audible])

  return (
    <div ref={box} className="relative aspect-video overflow-hidden rounded-lg bg-black">
      <video ref={video} poster={poster} muted playsInline preload="none"
        className="absolute inset-0 h-full w-full object-contain" />
    </div>
  )
}

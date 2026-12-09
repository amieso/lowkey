'use client'

import { useEffect, useState, type RefObject } from 'react'

/**
 * Tracks a video's playback clock for coarse UI: the time readout and which
 * chapter is active.
 *
 * It follows the media events only (`timeupdate` fires ~4x a second), on
 * purpose: smooth motion (progress fills, playheads) comes from
 * `useVideoLinkedAnimation`, which runs on the compositor. Sampling the clock
 * on requestAnimationFrame would wake the main thread on every display refresh
 * and stop Chrome from treating the playing video as a cheap overlay.
 *
 * Returns the setter too, so callers can push a value in for immediate feedback
 * when the user scrubs or skips. Pass `freeze` while a scrub is in progress so
 * the media events don't fight the user's drag position.
 */
export function useVideoTime(
  videoRef: RefObject<HTMLVideoElement | null>,
  freeze = false,
): [number, (time: number) => void] {
  const [currentTime, setCurrentTime] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!video || freeze) return

    const sync = () => setCurrentTime(video.currentTime)
    sync()
    const events = ['timeupdate', 'seeked', 'play', 'pause', 'ended']
    events.forEach((type) => video.addEventListener(type, sync))
    return () => events.forEach((type) => video.removeEventListener(type, sync))
  }, [videoRef, freeze])

  return [currentTime, setCurrentTime]
}

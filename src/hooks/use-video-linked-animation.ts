'use client'

import { createContext, useContext, useEffect, useLayoutEffect, type RefObject } from 'react'

// Layout effect so a (re)started animation is in place before the first paint:
// no frame where a fill flashes back to empty. Plain effect on the server.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Whether video-linked animations below should run. Provide `false` while
 * they are hidden: Chrome can't composite an animation on an element it
 * doesn't paint, so a hidden one ticks on the main thread every frame
 * (measured: ~11% of a core). Re-enabling resyncs to the media clock.
 */
export const VideoAnimationsActive = createContext(true)

// Resync only when the animation has drifted this far from the media clock.
// Every resync costs a main-thread frame, so small drift is left alone.
const DRIFT_MS = 60

/**
 * Plays a compositor animation in lockstep with a video, with no per-frame
 * JavaScript.
 *
 * `keyframes` describe the WHOLE video: a keyframe's `offset` is its moment in
 * the video as a fraction of `duration` (seconds). The animation runs linearly
 * for `duration`, and its clock follows the video's clock: it plays, pauses,
 * seeks and changes rate with the media, and stalls while the video buffers.
 *
 * Use only compositor properties (`transform`, `opacity`). Then playback needs
 * no main-thread frames at all, so Chrome can hand the video straight to the
 * GPU compositor (and, on macOS, to a hardware overlay). A requestAnimationFrame
 * loop that sets React state forces a full style/layout/paint/commit pass on
 * every display refresh instead.
 */
export function useVideoLinkedAnimation(
  elementRef: RefObject<Element | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  keyframes: Keyframe[] | null,
  duration: number,
) {
  const active = useContext(VideoAnimationsActive)
  // Keyframes are usually built inline; key the effect on their content.
  const keyframesKey = keyframes ? JSON.stringify(keyframes) : ''

  useIsoLayoutEffect(() => {
    const el = elementRef.current
    const video = videoRef.current
    if (!active || !el || !video || !keyframes || !(duration > 0)) return

    const totalMs = duration * 1000
    const anim = el.animate(keyframes, { duration: totalMs, fill: 'both', easing: 'linear' })
    anim.pause()

    const mediaMs = () => Math.max(0, Math.min(totalMs, video.currentTime * 1000))

    const seek = () => {
      anim.currentTime = mediaMs()
    }

    const sync = () => {
      if (anim.playbackRate !== video.playbackRate) anim.playbackRate = video.playbackRate
      seek()
      // readyState < 3: the media has no future data, so it is stalled.
      if (video.paused || video.ended || video.seeking || video.readyState < 3) anim.pause()
      else anim.play()
    }

    const correctDrift = () => {
      const t = anim.currentTime
      if (typeof t !== 'number' || Math.abs(t - mediaMs()) > DRIFT_MS) seek()
    }

    sync()
    const events = ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'ratechange', 'ended', 'loadeddata']
    events.forEach((type) => video.addEventListener(type, sync))
    video.addEventListener('timeupdate', correctDrift)

    return () => {
      events.forEach((type) => video.removeEventListener(type, sync))
      video.removeEventListener('timeupdate', correctDrift)
      anim.cancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, elementRef, videoRef, keyframesKey, duration])
}

/**
 * Keyframes that move a full-width fill from hidden to fully shown across the
 * `[start, end]` span of the video (seconds). Pair with a fill element that is
 * `width: 100%` inside an `overflow: hidden` track: it slides in from the left,
 * so rounded ends never get squashed the way `scaleX` would squash them.
 */
export function fillKeyframes(start: number, end: number, duration: number): Keyframe[] | null {
  if (!(duration > 0) || end <= start) return null
  const a = clamp01(start / duration)
  const b = clamp01(end / duration)
  return [
    { offset: 0, transform: 'translateX(-100%)' },
    { offset: a, transform: 'translateX(-100%)' },
    { offset: b, transform: 'translateX(0%)' },
    { offset: 1, transform: 'translateX(0%)' },
  ]
}

/**
 * Keyframes for a playhead wrapper (full width of its track, the marker at its
 * left edge): it travels left-to-right across `[start, end]` and is visible
 * only during that span, so a playhead per chapter shows just the active one.
 */
export function playheadKeyframes(start: number, end: number, duration: number): Keyframe[] | null {
  if (!(duration > 0) || end <= start) return null
  const a = clamp01(start / duration)
  const b = clamp01(end / duration)
  const isLast = b >= 1
  return [
    { offset: 0, transform: 'translateX(0%)', opacity: a === 0 ? 1 : 0 },
    { offset: a, transform: 'translateX(0%)', opacity: a === 0 ? 1 : 0 },
    { offset: a, transform: 'translateX(0%)', opacity: 1 },
    { offset: b, transform: 'translateX(100%)', opacity: 1 },
    { offset: b, transform: 'translateX(100%)', opacity: isLast ? 1 : 0 },
    { offset: 1, transform: 'translateX(100%)', opacity: isLast ? 1 : 0 },
  ]
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n))
}

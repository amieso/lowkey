'use client'

import { createContext, useContext } from 'react'

export const HOOK_SECONDS = 5

// One clock drives every clip on the hook wall, so at any moment all openings
// sit at the same second and can be compared frame against frame. The clock
// owns the time; videos are snapped to it when they join, when it wraps and
// when someone scrubs. The time itself reaches the page as a CSS variable
// (--t, seconds) written once per frame, so the progress bars never re-render.
export class HookClock {
  private start = performance.now()
  private frozenAt: number | null = null
  private last = 0
  private clips = new Set<HTMLVideoElement>()
  private listeners = new Set<() => void>()

  get paused() { return this.frozenAt !== null }

  now() {
    if (this.frozenAt !== null) return this.frozenAt
    return ((performance.now() - this.start) / 1000) % HOOK_SECONDS
  }

  /** Called once per animation frame. Returns the time it rendered. */
  tick() {
    const t = this.now()
    if (!this.paused && t < this.last) {
      // Wrapped: every clip starts over together, which also absorbs any stall.
      this.clips.forEach((v) => this.snap(v, 0, true))
    }
    this.last = t
    return t
  }

  join(video: HTMLVideoElement) {
    this.clips.add(video)
    this.snap(video, this.now(), !this.paused)
  }

  leave(video: HTMLVideoElement) {
    this.clips.delete(video)
  }

  pause(at = this.now()) {
    this.frozenAt = Math.min(Math.max(at, 0), HOOK_SECONDS - 0.01)
    this.clips.forEach((v) => this.snap(v, this.frozenAt!, false))
    this.emit()
  }

  play() {
    if (this.frozenAt === null) return
    this.start = performance.now() - this.frozenAt * 1000
    this.last = this.frozenAt
    this.frozenAt = null
    this.clips.forEach((v) => this.snap(v, this.last, true))
    this.emit()
  }

  restart() {
    if (this.paused) return this.pause(0)
    this.start = performance.now()
    this.last = 0
    this.clips.forEach((v) => this.snap(v, 0, true))
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit() { this.listeners.forEach((l) => l()) }

  private snap(video: HTMLVideoElement, t: number, playing: boolean) {
    if (Math.abs(video.currentTime - t) > 0.04) video.currentTime = t
    if (playing) video.play().catch(() => {})
    else video.pause()
  }
}

export const HookClockContext = createContext<HookClock | null>(null)

export function useHookClock() {
  const clock = useContext(HookClockContext)
  if (!clock) throw new Error('useHookClock outside HookWall')
  return clock
}

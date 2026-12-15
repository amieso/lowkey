'use client'

import { useEffect, useRef, useImperativeHandle, forwardRef, useState, useCallback } from 'react'
import Hls from 'hls.js'

export interface QualityLevel {
  height: number
  index: number
}

export interface VideoPlayerHandle {
  play: () => void
  pause: () => void
  setMuted: (muted: boolean) => void
  getVideoElement: () => HTMLVideoElement | null
  getQualityLevels: () => QualityLevel[]
  getCurrentQuality: () => number
  setQuality: (index: number) => void
  /** Pre-fetch the top rendition (hover/expand) so it's already sharp by click. */
  setUpscale: (on: boolean) => void
  /** Jump to the start in full quality, dropping any low-res preview buffer. */
  restart: () => void
}

interface VideoPlayerProps {
  src: string
  poster?: string
  className?: string
  startMuted?: boolean
  initialTime?: number
  /** Expanded (watching) vs collapsed grid preview — deepens the buffer when true. */
  expanded?: boolean
  /** Another video is focused — freeze segment loading so the focused player gets the whole pipe. */
  backgrounded?: boolean
  onQualityLevelsChange?: (levels: QualityLevel[]) => void
}

// Shallow buffer for looping grid previews (less wasted data); deeper once a
// video is expanded and actually being watched.
// 3s is under one ~5s Mux segment on purpose: a preview fetches its second
// segment only ~2s into playback, so when a screenful of cards starts at once
// every card's first segment goes ahead of anyone's second.
const PREVIEW_BUFFER_LENGTH = 3
const WATCHING_BUFFER_LENGTH = 30
// maxBufferLength alone is only a FLOOR: hls.js keeps filling up to 60MB, i.e.
// the whole video, per preview. maxMaxBufferLength is the actual cap.
const WATCHING_BUFFER_CAP = 120
const MAX_MEDIA_RECOVERIES = 3
// Shift the media timeline slightly off zero. hls.js aligns timestamps to the
// first segment it loads; when that isn't segment 0 (previews start at 5s),
// segment 0 can land a few ms BEFORE zero, where the browser drops its only
// keyframe. Going back to the start then hangs, refetching it forever. That hit
// 14 of 107 videos. Seeks to the start are nudged past the shift.
const TIMELINE_OFFSET = 0.1
const EARLIEST_TIME = 0.15
const MAX_RETRY_DELAY_MS = 8000
const RESCUE_AFTER_MS = 5000

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  function VideoPlayer({ src, poster, className = '', startMuted = true, initialTime = 0, expanded = false, backgrounded = false, onQualityLevelsChange }, ref) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const hlsRef = useRef<Hls | null>(null)
    // Latched: only where playback STARTS. A later change must not rebuild hls.
    const initialTimeRef = useRef(initialTime)
    const upscaleRef = useRef(false)
    const isDownloadingRef = useRef(false)
    const segmentsLoadedRef = useRef(0)
    const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([])
    const [currentQuality, setCurrentQuality] = useState(-1) // -1 = auto

    const getQualityLevels = useCallback(() => qualityLevels, [qualityLevels])
    const getCurrentQuality = useCallback(() => currentQuality, [currentQuality])

    const setQuality = useCallback((index: number) => {
      const hls = hlsRef.current
      if (hls) {
        hls.currentLevel = index
        setCurrentQuality(index)
      }
    }, [])

    // Lift the player-size cap and queue the top rendition so the high-quality
    // segments are buffered before the card is even clicked. Reverting drops
    // back to size-capped auto. No-op until levels are known (re-applied on
    // MANIFEST_PARSED), and harmless on Safari's native HLS (no hls instance).
    const applyUpscale = useCallback(() => {
      const hls = hlsRef.current
      if (!hls || hls.levels.length === 0) return
      if (upscaleRef.current) {
        hls.config.capLevelToPlayerSize = false
        hls.nextLevel = hls.levels.length - 1
      } else {
        // On a fresh preview this also overrides startLevel, so ABR picks the
        // first rendition (usually 480p). That's wanted: the first segment is
        // what shows full-screen for ~5s after an arrow-key switch, and the
        // lowest rendition (270p) looks bad there.
        hls.nextLevel = -1
        hls.config.capLevelToPlayerSize = true
      }
    }, [])

    const setUpscale = useCallback((on: boolean) => {
      upscaleRef.current = on
      applyUpscale()
    }, [applyUpscale])

    const restart = useCallback(() => {
      const videoEl = videoRef.current
      if (!videoEl) return
      if (videoEl.currentTime > 0.2) videoEl.currentTime = 0
      const hls = hlsRef.current
      // currentLevel (unlike nextLevel) flushes everything buffered. Otherwise
      // the preview's small segment plays full-screen once playback reaches it.
      if (hls && upscaleRef.current && hls.levels.length > 0) hls.currentLevel = hls.levels.length - 1
    }, [])

    useImperativeHandle(ref, () => ({
      play: () => videoRef.current?.play().catch(() => {}),
      pause: () => videoRef.current?.pause(),
      setMuted: (muted: boolean) => {
        if (videoRef.current) {
          videoRef.current.muted = muted
        }
      },
      getVideoElement: () => videoRef.current,
      getQualityLevels,
      getCurrentQuality,
      setQuality,
      setUpscale,
      restart,
    }), [getQualityLevels, getCurrentQuality, setQuality, setUpscale, restart])

    useEffect(() => {
      const videoEl = videoRef.current
      if (!videoEl || !src) return
      // In this player's own timeline, which hls.js runs slightly shifted.
      const initialTime =
        initialTimeRef.current > 0 && Hls.isSupported()
          ? initialTimeRef.current + TIMELINE_OFFSET
          : initialTimeRef.current
      let hasAppliedInitialTime = false

      const applyInitialTime = () => {
        if (hasAppliedInitialTime || !Number.isFinite(initialTime) || initialTime <= 0) return

        const duration = videoEl.duration
        const maxTime = Number.isFinite(duration) && duration > 0
          ? Math.max(0, duration - 0.1)
          : initialTime
        const targetTime = Math.min(initialTime, maxTime)

        if (targetTime <= 0) {
          hasAppliedInitialTime = true
          return
        }

        try {
          videoEl.currentTime = targetTime
          hasAppliedInitialTime = true
        } catch {
          // Wait for metadata/canplay and retry
        }
      }

      const handleLoadedMetadata = () => {
        applyInitialTime()
      }

      // The native `loop` attribute is ignored when HLS.js feeds playback
      // through Media Source Extensions (Chrome/Firefox/Edge) — the element
      // fires `ended` and stops instead of restarting. Loop manually so grid
      // previews keep cycling. (Safari's native HLS path honours `loop`, but
      // this handler is harmless there.)
      const handleEnded = () => {
        try {
          videoEl.currentTime = 0
          videoEl.play().catch(() => {})
        } catch {
          // currentTime can throw if the media detached mid-teardown — ignore.
        }
      }
      videoEl.addEventListener('ended', handleEnded)

      videoEl.addEventListener('loadedmetadata', handleLoadedMetadata)

      if (Hls.isSupported()) {
        const hls = new Hls({
          // Start at the lowest rendition so the first frame paints fast, then
          // let ABR ramp up. The biggest perceptible-load win for the grid.
          startLevel: 0,
          // Never fetch a rendition larger than the element: tiny in the grid,
          // full resolution once expanded — adjusts automatically, no reload.
          capLevelToPlayerSize: true,
          // Skip the bandwidth probe; commit to the start level immediately.
          testBandwidth: false,
          // Fetch the segment at the start point first, not segment 0.
          startPosition: initialTime > 0 ? initialTime : -1,
          timelineOffset: TIMELINE_OFFSET,
          maxBufferLength: PREVIEW_BUFFER_LENGTH,
          maxMaxBufferLength: PREVIEW_BUFFER_LENGTH,
        })
        hlsRef.current = hls
        hls.loadSource(src)
        hls.attachMedia(videoEl)

        const keepOffZero = () => {
          if (videoEl.currentTime < EARLIEST_TIME - 0.01) videoEl.currentTime = EARLIEST_TIME
        }
        videoEl.addEventListener('seeking', keepOffZero)

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          const levels: QualityLevel[] = data.levels.map((level, index) => ({
            height: level.height,
            index,
          }))
          setQualityLevels(levels)
          onQualityLevelsChange?.(levels)
          applyInitialTime()
          applyUpscale()
          videoEl.play().catch(() => {})
        })

        // A fatal error stops hls.js for good, so without this one timed-out
        // request leaves the player dead until a page reload. Network errors
        // retry for as long as the card is mounted (it may just be offline);
        // media errors give up, since a broken asset won't fix itself.
        let failures = 0
        let mediaFailures = 0 // never reset: a bad segment can buffer, then fail to decode
        let recoveryTimer: number | undefined
        isDownloadingRef.current = false
        hls.on(Hls.Events.FRAG_LOADING, () => { isDownloadingRef.current = true })
        hls.on(Hls.Events.FRAG_LOADED, () => {
          isDownloadingRef.current = false
          segmentsLoadedRef.current += 1
        })
        hls.on(Hls.Events.FRAG_BUFFERED, () => { failures = 0 })
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return
          const isMediaError = data.type === Hls.ErrorTypes.MEDIA_ERROR
          if (!isMediaError && data.type !== Hls.ErrorTypes.NETWORK_ERROR) return
          if (isMediaError && ++mediaFailures > MAX_MEDIA_RECOVERIES) return
          const delay = Math.min(500 * 2 ** failures, MAX_RETRY_DELAY_MS)
          failures += 1
          window.clearTimeout(recoveryTimer)
          recoveryTimer = window.setTimeout(() => {
            if (isMediaError) hls.recoverMediaError()
            // startLoad can't re-request a manifest that never parsed.
            else if (hls.levels.length === 0) hls.loadSource(src)
            else hls.startLoad()
          }, delay)
        })

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          if (hls.autoLevelEnabled) {
            setCurrentQuality(-1)
          } else {
            setCurrentQuality(data.level)
          }
        })

        return () => {
          videoEl.removeEventListener('loadedmetadata', handleLoadedMetadata)
          videoEl.removeEventListener('ended', handleEnded)
          window.clearTimeout(recoveryTimer)
          videoEl.removeEventListener('seeking', keepOffZero)
          hls.destroy()
          hlsRef.current = null
          setQualityLevels([])
        }
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari native HLS support - no quality control available
        videoEl.src = src
        applyInitialTime()
        videoEl.play().catch(() => {})

        return () => {
          videoEl.removeEventListener('loadedmetadata', handleLoadedMetadata)
          videoEl.removeEventListener('ended', handleEnded)
        }
      }

      return () => {
        videoEl.removeEventListener('loadedmetadata', handleLoadedMetadata)
        videoEl.removeEventListener('ended', handleEnded)
      }
    }, [src, onQualityLevelsChange, applyUpscale])

    // Deepen the buffer once expanded (and shrink it back on collapse) by
    // mutating the live config — HLS.js reads this continuously, so no reload.
    useEffect(() => {
      const hls = hlsRef.current
      if (!hls) return
      hls.config.maxBufferLength = expanded ? WATCHING_BUFFER_LENGTH : PREVIEW_BUFFER_LENGTH
      hls.config.maxMaxBufferLength = expanded ? WATCHING_BUFFER_CAP : PREVIEW_BUFFER_LENGTH
    }, [expanded])

    // Safety net for the video being watched. Jumping back can, rarely, leave
    // hls.js idle or refetching one segment forever. If the video wants to play
    // but stands still, and it isn't just a slow download, rebuild the stream
    // where it stopped.
    useEffect(() => {
      if (!expanded) return
      let lastTime = -1
      let stillSince = performance.now()
      let segmentsBefore = segmentsLoadedRef.current
      const timer = window.setInterval(() => {
        const videoEl = videoRef.current
        const hls = hlsRef.current
        if (!videoEl || !hls) return
        const now = performance.now()
        if (videoEl.paused || videoEl.readyState >= 3 || videoEl.currentTime !== lastTime) {
          lastTime = videoEl.currentTime
          stillSince = now
          segmentsBefore = segmentsLoadedRef.current
          return
        }
        if (now - stillSince < RESCUE_AFTER_MS) return
        const isLooping = segmentsLoadedRef.current - segmentsBefore >= 3
        if (isDownloadingRef.current && !isLooping) return
        stillSince = now
        segmentsBefore = segmentsLoadedRef.current
        hls.config.startPosition = Math.max(videoEl.currentTime, EARLIEST_TIME)
        hls.loadSource(src)
      }, 1000)
      return () => window.clearInterval(timer)
    }, [expanded, src])

    // While another video is focused, halt this player's segment fetching so the
    // focused player gets the entire bandwidth budget — the grid previews are
    // hidden behind the backdrop anyway. Resume the moment nothing else is
    // focused. No-op on Safari's native HLS (no hls instance to control).
    useEffect(() => {
      const hls = hlsRef.current
      if (!hls) return
      if (backgrounded) hls.stopLoad()
      else hls.startLoad()
    }, [backgrounded])

    return (
      <video
        ref={videoRef}
        poster={poster}
        muted={startMuted}
        loop
        playsInline
        preload="auto"
        className={`h-full w-full object-cover rounded-lg ${className}`}
      />
    )
  }
)

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { PlayIcon, PauseIcon } from '@/components/ui/player-icons'
import { formatDuration } from '@/lib/utils'
import { Chapter } from '@/types/video'
import { SegmentedSeekBar } from './segmented-seek-bar'
import { ChapterTimeline } from './chapter-timeline'
import { SpeedSelector } from './speed-selector'
import { ResolutionSelector } from './resolution-selector'
import { FullscreenButton } from './fullscreen-button'
import { SkipButton } from './skip-button'
import { VolumeSlider } from './volume-slider'
import { QualityLevel } from './video-player'
import { useVideoTime } from '@/hooks/use-video-time'
import { VideoAnimationsActive } from '@/hooks/use-video-linked-animation'

const HIDE_FADE_MS = 300
const IDLE_MS = 1500

interface PlayerControlsProps {
  videoRef: React.RefObject<HTMLVideoElement | null>
  duration: number
  chapters?: Chapter[]
  containerRef?: React.RefObject<HTMLElement | null>
  qualityLevels?: QualityLevel[]
  currentQuality?: number
  onQualityChange?: (index: number) => void
  /** Fourth-video newsletter ask, shown as a ghost chapter on the timeline. */
  signupChapter?: boolean
}

export function PlayerControls({
  videoRef,
  duration,
  chapters = [],
  containerRef,
  qualityLevels = [],
  currentQuality = -1,
  onQualityChange,
  signupChapter = false,
}: PlayerControlsProps) {
  const [isPlaying, setIsPlaying] = useState(true)
  const [isSeeking, setIsSeeking] = useState(false)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [currentTime, setCurrentTime] = useVideoTime(videoRef, isSeeking)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)

    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)

    return () => {
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
    }
  }, [videoRef])

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return

    if (isPlaying) {
      video.pause()
    } else {
      video.play().catch(() => {})
    }
  }, [videoRef, isPlaying])

  const handleSeek = useCallback((time: number) => {
    const video = videoRef.current
    if (!video) return

    video.currentTime = time
    setCurrentTime(time)
  }, [videoRef])

  const handleSkip = useCallback((seconds: number) => {
    const video = videoRef.current
    if (!video) return

    const newTime = Math.max(0, Math.min(duration, video.currentTime + seconds))
    video.currentTime = newTime
    setCurrentTime(newTime)
  }, [videoRef, duration])

  const handleSeekStart = useCallback(() => setIsSeeking(true), [])
  const handleSeekEnd = useCallback(() => setIsSeeking(false), [])

  // Cursor-idle tracking: after 1.5s without mouse movement over the player
  // (or after the cursor leaves it), the controls get out of the way. While
  // playing they hide completely (with the cursor); while paused the chapter
  // timeline shrinks to a thin bar. Any movement brings them back. Never while
  // dragging or while the cursor rests on the controls.
  //
  // Hiding fully during playback is also the biggest performance lever: with
  // nothing drawn over the video, Chrome can hand its frames straight to the
  // display (a hardware overlay on macOS) instead of compositing the controls
  // over every frame.
  const [cursorIdle, setCursorIdle] = useState(false)
  const controlsRef = useRef<HTMLDivElement>(null)
  const isSeekingRef = useRef(false)
  isSeekingRef.current = isSeeking

  useEffect(() => {
    let timer: number | null = null
    // Where the pointer last was. Resting on any player control (marked
    // data-idle-pin) keeps everything shown: a still cursor stops producing
    // events, so the timer would otherwise hide the control under it.
    let lastTarget: Element | null = null

    const arm = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (isSeekingRef.current || lastTarget?.closest('[data-idle-pin]')) return
        setCursorIdle(true)
      }, IDLE_MS)
    }
    // Any movement anywhere wakes the controls, not only over the video: the
    // title row and close button sit outside the frame.
    const wake = (event: Event) => {
      if (event.target instanceof Element) lastTarget = event.target
      setCursorIdle(false)
      arm()
    }
    const leave = () => {
      lastTarget = null
      arm()
    }

    window.addEventListener('mousemove', wake, { passive: true })
    window.addEventListener('pointerdown', wake, { passive: true })
    window.addEventListener('keydown', wake)
    document.documentElement.addEventListener('mouseleave', leave)
    arm()

    return () => {
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
      document.documentElement.removeEventListener('mouseleave', leave)
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [])

  // The signup chapter keeps the controls up until it's answered or closed;
  // hiding them mid-sentence would make the ask vanish under the cursor idle.
  const [signupOpen, setSignupOpen] = useState(signupChapter)
  useEffect(() => setSignupOpen(signupChapter), [signupChapter])
  const handleSignupClose = useCallback(() => setSignupOpen(false), [])

  const hidden = cursorIdle && isPlaying && !signupOpen

  // Stop the progress animations once the fade-out has finished (they'd tick
  // on the main thread while hidden), and restart them the moment we show.
  const [animationsActive, setAnimationsActive] = useState(true)
  useEffect(() => {
    if (!hidden) {
      setAnimationsActive(true)
      return
    }
    const timer = window.setTimeout(() => setAnimationsActive(false), HIDE_FADE_MS + 50)
    return () => window.clearTimeout(timer)
  }, [hidden])

  // Hide the cursor with the controls, like any video player. The same
  // attribute fades the title row above the frame (a CSS sibling rule in
  // globals.css), whose glass buttons would otherwise overlap the video.
  useEffect(() => {
    const el = containerRef?.current
    if (!el) return
    if (hidden) el.dataset.controlsHidden = ''
    else delete el.dataset.controlsHidden
    return () => {
      delete el.dataset.controlsHidden
    }
  }, [hidden, containerRef])

  const handleSpeedChange = useCallback((speed: number) => {
    const video = videoRef.current
    if (!video) return

    video.playbackRate = speed
    setPlaybackSpeed(speed)
  }, [videoRef])

  return (
    // z-40 keeps the controls above the click-to-toggle overlay (z-30 in
    // video-card), which only excludes the bottom 80px — the fullscreen
    // chapter timeline is taller than that
    <div
      ref={controlsRef}
      data-idle-pin=""
      className={`absolute bottom-0 left-0 right-0 z-40 transition-[opacity,visibility] duration-[var(--fade)] ${
        hidden ? 'invisible opacity-0' : 'visible opacity-100'
      }`}
      style={{ '--fade': `${HIDE_FADE_MS}ms` } as React.CSSProperties}
    >
      {/* Dark overlay for contrast. Deliberately no backdrop-blur here: it sits
          on the playing video, so the blur re-renders on every video frame. */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none" />

      <VideoAnimationsActive.Provider value={animationsActive || !hidden}>
      {/* Seek bar: labeled chapter timeline when chapters exist, thin segmented bar otherwise */}
      <div className="relative px-4 pt-8">
        {chapters.length > 0 ? (
          <ChapterTimeline
            chapters={chapters}
            currentTime={currentTime}
            videoRef={videoRef}
            duration={duration}
            onSeek={handleSeek}
            onSeekStart={handleSeekStart}
            onSeekEnd={handleSeekEnd}
            compact={cursorIdle && !isPlaying && !signupOpen}
            signupChapter={signupOpen}
            onSignupClose={handleSignupClose}
          />
        ) : (
          <SegmentedSeekBar
            chapters={chapters}
            videoRef={videoRef}
            duration={duration}
            onSeek={handleSeek}
            onSeekStart={handleSeekStart}
            onSeekEnd={handleSeekEnd}
          />
        )}
      </div>

      </VideoAnimationsActive.Provider>

      {/* Controls row - 3 column layout */}
      <div className="relative flex items-center justify-between px-4 pt-2 pb-5">
        {/* Left controls */}
        <div className="flex items-center gap-1 flex-1">
          {/* Play/Pause */}
          <button
            onClick={togglePlay}
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10 transition-colors"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <PauseIcon className="w-5 h-5 text-white" />
            ) : (
              <PlayIcon className="w-5 h-5 text-white" />
            )}
          </button>

          {/* Skip backward 5s - hidden on mobile */}
          <div className="hidden sm:block">
            <SkipButton direction="backward" onSkip={handleSkip} />
          </div>

          {/* Skip forward 5s - hidden on mobile */}
          <div className="hidden sm:block">
            <SkipButton direction="forward" onSkip={handleSkip} />
          </div>

          {/* Volume with slider */}
          <VolumeSlider videoRef={videoRef} />
        </div>

        {/* Center - Time display */}
        <div className="flex-shrink-0">
          <span className="text-xs text-white font-mono tabular-nums">
            {formatDuration(Math.floor(currentTime))} / {formatDuration(duration)}
          </span>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-1 flex-1 justify-end">
          {/* Resolution selector */}
          {qualityLevels.length > 0 && onQualityChange && (
            <ResolutionSelector
              levels={qualityLevels}
              currentLevel={currentQuality}
              onLevelChange={onQualityChange}
            />
          )}

          {/* Speed selector - hidden on mobile */}
          <div className="hidden sm:block">
            <SpeedSelector
              currentSpeed={playbackSpeed}
              onSpeedChange={handleSpeedChange}
            />
          </div>

          {/* Fullscreen */}
          <FullscreenButton containerRef={containerRef} videoRef={videoRef} />
        </div>
      </div>
    </div>
  )
}

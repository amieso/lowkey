'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { Chapter } from '@/types/video'
import { useVideoLinkedAnimation, fillKeyframes, playheadKeyframes } from '@/hooks/use-video-linked-animation'
import { SignupChapter } from './signup-chapter'

interface ChapterTimelineProps {
  chapters: Chapter[]
  /** Coarse clock (~4Hz) for the active-chapter styling only. */
  currentTime: number
  /** Drives the fill and playhead on the compositor, frame-accurate. */
  videoRef: React.RefObject<HTMLVideoElement | null>
  duration: number
  onSeek: (time: number) => void
  onSeekStart: () => void
  onSeekEnd: () => void
  /** Shrunken idle state: thin fill bars, no labels/ticks/caret. */
  compact?: boolean
  /** Grow the newsletter ask as a trailing ghost chapter. */
  signupChapter?: boolean
  onSignupClose?: () => void
}

const TICK_COUNT = 48

export function ChapterTimeline({
  chapters,
  currentTime,
  videoRef,
  duration,
  onSeek,
  onSeekStart,
  onSeekEnd,
  compact = false,
  signupChapter = false,
  onSignupClose,
}: ChapterTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pillRefs = useRef<(HTMLDivElement | null)[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const getSegmentEndTime = (index: number) => {
    return chapters[index + 1]?.startTime ?? duration
  }

  const getSegmentWidth = (index: number) => {
    const start = chapters[index].startTime
    const end = getSegmentEndTime(index)
    return ((end - start) / duration) * 100
  }

  const activeIndex = (() => {
    for (let i = chapters.length - 1; i >= 0; i--) {
      if (currentTime >= chapters[i].startTime) return i
    }
    return 0
  })()

  // Map a clientX to a time by walking the actual pill rects, so the
  // flex gaps between pills never skew the seek position
  const getTimeFromX = useCallback((clientX: number) => {
    if (duration <= 0) return null
    const rects = pillRefs.current
      .map((el, i) => (el ? { rect: el.getBoundingClientRect(), index: i } : null))
      .filter((r): r is { rect: DOMRect; index: number } => r !== null)
    if (rects.length === 0) return null

    for (const { rect, index } of rects) {
      if (clientX <= rect.right) {
        const start = chapters[index].startTime
        const end = chapters[index + 1]?.startTime ?? duration
        const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
        return start + frac * (end - start)
      }
    }
    return duration
  }, [chapters, duration])

  const seekTo = useCallback((clientX: number) => {
    const time = getTimeFromX(clientX)
    if (time !== null) {
      onSeek(time)
    }
  }, [getTimeFromX, onSeek])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    onSeekStart()
    seekTo(e.clientX)
  }, [onSeekStart, seekTo])

  useEffect(() => {
    if (!isDragging) return

    const handleGlobalMouseMove = (e: MouseEvent) => seekTo(e.clientX)
    const handleGlobalMouseUp = () => {
      setIsDragging(false)
      onSeekEnd()
    }

    window.addEventListener('mousemove', handleGlobalMouseMove)
    window.addEventListener('mouseup', handleGlobalMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove)
      window.removeEventListener('mouseup', handleGlobalMouseUp)
    }
  }, [isDragging, seekTo, onSeekEnd])

  return (
    <div className="relative select-none">
      {/* Chapter pills */}
      <div
        ref={containerRef}
        className="relative flex gap-1.5 cursor-pointer"
        onMouseDown={handleMouseDown}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {chapters.map((chapter, index) => {
          const isActive = index === activeIndex

          return (
            <div
              key={chapter.id}
              ref={(el) => { pillRefs.current[index] = el }}
              // 3px fully rounds the 6px compact bar; using it instead of
              // rounded-full (9999px) keeps the radius transition in visible
              // range so it animates in step with the height
              className={`relative flex items-center justify-center transition-all duration-300 ease-out ${
                compact ? 'h-1.5 rounded-[3px]' : 'h-10 rounded-xl'
              } ${
                isActive
                  ? `bg-white/30 ${compact ? '' : 'scale-y-[1.08]'}`
                  : hoveredIndex === index
                    ? 'bg-white/20'
                    : 'bg-white/10'
              }`}
              style={{ width: `${getSegmentWidth(index)}%` }}
              onMouseEnter={() => setHoveredIndex(index)}
            >
              <span
                className={`text-xs font-medium whitespace-nowrap overflow-hidden text-ellipsis px-2 transition-opacity duration-200 ${
                  isActive ? 'text-white' : 'text-white/70'
                } ${compact ? 'opacity-0' : 'opacity-100'}`}
              >
                {chapter.title}
              </span>

              <PillProgress
                videoRef={videoRef}
                start={chapter.startTime}
                end={getSegmentEndTime(index)}
                duration={duration}
                compact={compact}
              />
            </div>
          )
        })}
        {signupChapter && onSignupClose && (
          <SignupChapter compact={compact} onClose={onSignupClose} />
        )}
      </div>

      {/* Tick ruler */}
      <div
        className={`flex justify-between px-px overflow-hidden transition-all duration-300 ease-out ${
          compact ? 'mt-0 h-0 opacity-0' : 'mt-2 h-[5px] opacity-100'
        }`}
        aria-hidden
      >
        {Array.from({ length: TICK_COUNT }, (_, i) => (
          <div key={i} className="w-px h-full bg-white/30" />
        ))}
      </div>
    </div>
  )
}

// The played portion and the playhead of one chapter pill. Both run on the
// compositor in step with the video (see useVideoLinkedAnimation), so playback
// re-renders nothing. The playhead shows only while its chapter is playing.
function PillProgress({
  videoRef,
  start,
  end,
  duration,
  compact,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>
  start: number
  end: number
  duration: number
  compact: boolean
}) {
  const fillRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  useVideoLinkedAnimation(fillRef, videoRef, fillKeyframes(start, end, duration), duration)
  useVideoLinkedAnimation(headRef, videoRef, playheadKeyframes(start, end, duration), duration)

  return (
    <>
      {/* Compact fill — the played portion, like a classic thin bar */}
      <div
        className={`absolute inset-0 overflow-hidden rounded-[3px] transition-opacity duration-300 pointer-events-none ${
          compact ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div ref={fillRef} className="h-full w-full bg-white will-change-transform" />
      </div>

      {/* Playhead: vertical line with a caret on top, carried across the pill */}
      <div
        className={`absolute inset-0 pointer-events-none ${compact ? 'invisible' : ''}`}
        aria-hidden
      >
        <div ref={headRef} className="absolute inset-0 will-change-transform">
          <div className="absolute -top-[9px] -bottom-px left-[-0.5px] w-px">
            <div className="absolute inset-0 bg-white" />
            <div
              className="absolute -top-px left-1/2 -translate-x-1/2 w-0 h-0"
              style={{
                borderLeft: '5px solid transparent',
                borderRight: '5px solid transparent',
                borderTop: '7px solid white',
              }}
            />
          </div>
        </div>
      </div>
    </>
  )
}

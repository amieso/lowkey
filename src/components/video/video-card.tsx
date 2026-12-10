'use client'

import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { motion } from 'framer-motion'
import { Chapter, Video } from '@/types/video'
import { getChaptersForVideo } from '@/data/chapters'
import { sizedThumbnail, thumbnailTime, platformName } from '@/lib/utils'
import { queueAhead, trackLoading, keepMounted, forgetMounted } from '@/lib/preview-queue'
import placeholders from '@/data/placeholders.json'
import { lockScroll, unlockScroll } from '@/lib/scroll-lock'
import { CompanyLink } from '@/components/ui/company-link'
import { PlayIcon, PauseIcon, CloseIcon } from '@/components/ui/player-icons'
import { VideoPlayer, VideoPlayerHandle, QualityLevel } from './modal/video-player'
import { PlayerControls } from './modal/player-controls'
import { VideoMetrics } from './video-metrics'
import { useIntroContext } from '@/context/intro-context'
import { trackGoal, GOALS } from '@/lib/analytics'
import { usePageVisible } from '@/hooks/use-page-visible'
import { useWatchTime } from '@/hooks/use-watch-time'
import { useIsMobile } from '@/hooks/use-is-mobile'
import { MobilePlayerPanel } from './modal/mobile-player-panel'
import { PlayerEmailCapture } from './modal/player-email-capture'
import { LiquidGlass } from '@/components/ui/liquid-glass'

const SHARED_LAYOUT_TRANSITION = { duration: 0.3, ease: [0.22, 1, 0.36, 1] } as const
// Open morph (0.3s) plus margin, so the page never vanishes mid-transition.
const SOLO_DELAY_MS = 450
// A card must stay near the viewport this long before its player mounts, so a
// fast scroll doesn't start a stream for every card it flies past.
const MOUNT_DWELL_MS = 150
// How far ahead of the viewport previews load (see preview-queue): ~4 rows.
const AHEAD_MARGIN = '1000px'
const NEIGHBOUR_DELAY_MS = 2000
// Stretches 16-235 levels to 0-255, for thumbnails Mux renders too flat (see
// scripts/sync-placeholders.mjs), so they match the video that replaces them.
const RANGE_FIX = 'contrast(1.164) brightness(1.009)'
const MUX_IMAGE_HOST = 'https://image.mux.com/'
const SWIPE_CLOSE_THRESHOLD = 56
const WHEEL_CLOSE_THRESHOLD = 140
const WHEEL_RESET_MS = 180
// Wheel silence that ends the swallowed close gesture, and its hard cap.
const MOMENTUM_QUIET_MS = 400
const MOMENTUM_MAX_MS = 2500
// Consecutive non-rising deltas that mark the finger lifted (momentum phase).
const MOMENTUM_DECAY_RUN = 3
// On phones the expanded video is pinned near the top rather than centered, and
// all its chrome stacks in the letterbox space below (see MobilePlayerPanel), so
// the box is capped at just over half the viewport height to leave room.
const MOBILE_TOP = 'calc(env(safe-area-inset-top, 0px) + 14px)'
const MOBILE_MAX_VIDEO_HEIGHT = '52svh'

function widthOverHeight(aspectRatio: Video['aspectRatio']): string {
  switch (aspectRatio) {
    case '1:1': return '1'
    case '9:16': return '9 / 16'
    case '4:5': return '4 / 5'
    default: return '16 / 9'
  }
}

// Expanded box sizing per aspect ratio. Width is capped by viewport width and
// by the height available (100svh − chrome), converted via the ratio so the
// box always fits on screen whatever its shape.
function expandedWidth(aspectRatio: Video['aspectRatio'], mobile = false): string {
  if (mobile) {
    return `min(calc(100vw - 1.5rem), calc(${MOBILE_MAX_VIDEO_HEIGHT} * ${widthOverHeight(aspectRatio)}))`
  }
  switch (aspectRatio) {
    case '1:1':
      return 'min(880px, calc(100vw - 2rem), calc(100svh - 7rem))'
    case '9:16':
      return 'min(520px, calc(100vw - 2rem), calc((100svh - 7rem) * 9 / 16))'
    case '4:5':
      return 'min(700px, calc(100vw - 2rem), calc((100svh - 7rem) * 4 / 5))'
    default:
      return 'min(1254px, calc(100vw - 2rem), calc((100svh - 7rem) * 16 / 9))'
  }
}

function aspectClass(aspectRatio: Video['aspectRatio']): string {
  switch (aspectRatio) {
    case '1:1':
      return 'aspect-square'
    case '9:16':
      return 'aspect-[9/16]'
    case '4:5':
      return 'aspect-[4/5]'
    default:
      return 'aspect-video'
  }
}

// The expanded box is centered via `fixed inset-0 m-auto`, so its edges sit at
// 50% ± height/2, with height derived from expandedWidth through the aspect
// ratio. These place the chrome that floats outside the frame.
function expandedHeightExpr(aspectRatio: Video['aspectRatio'], mobile = false): string {
  const heightRatio =
    aspectRatio === '1:1' ? '1' :
    aspectRatio === '9:16' ? '16 / 9' :
    aspectRatio === '4:5' ? '5 / 4' :
    '9 / 16'
  return `((${expandedWidth(aspectRatio, mobile)}) * ${heightRatio})`
}

function aboveChromeTop(aspectRatio: Video['aspectRatio']): string {
  return `calc(50% - ${expandedHeightExpr(aspectRatio)} / 2 - 12px)`
}

// Mirror of aboveChromeTop: the letterbox strip below the frame, where the
// email capture pill sits.
function belowChromeTop(aspectRatio: Video['aspectRatio']): string {
  return `calc(50% + ${expandedHeightExpr(aspectRatio)} / 2 + 12px)`
}

// Top edge of the stacked mobile chrome: directly under the pinned video box.
function mobilePanelTop(aspectRatio: Video['aspectRatio']): string {
  return `calc(${MOBILE_TOP} + ${expandedHeightExpr(aspectRatio, true)} + 12px)`
}

// The chrome row (title, company, stats, actions) needs ~690px to lay out
// without truncating the title or wrapping the buttons. A portrait or square
// frame is narrower than that, so the row keeps its own comfortable width and
// simply extends past the frame edges. Landscape frames are already wider than
// the floor, so they stay flush with the video as before.
const MIN_CHROME_WIDTH = '880px'

function chromeWidth(aspectRatio: Video['aspectRatio']): string {
  return `max(${expandedWidth(aspectRatio)}, min(${MIN_CHROME_WIDTH}, calc(100vw - 2rem)))`
}

interface VideoCardProps {
  video: Video
  onSelect?: (video: Video) => void
  onClose?: () => void
  isExpanded?: boolean
  instant?: boolean
  disablePlayback?: boolean
  /** Mount + pre-upscale this card even off-screen (e.g. arrow-nav neighbours). */
  preload?: boolean
  /** First rows: load the thumbnail right away. The rest wait until near the
   *  viewport (their blur placeholder is inline). */
  eagerThumbnail?: boolean
  /** Another card is focused — pause this player's loading to free bandwidth. */
  backgrounded?: boolean
}

export const VideoCard = memo(function VideoCard({
  video,
  onSelect,
  onClose,
  isExpanded = false,
  instant = false,
  disablePlayback = false,
  preload = false,
  eagerThumbnail = false,
  backgrounded = false,
}: VideoCardProps) {
  const playerRef = useRef<VideoPlayerHandle>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const videoElRef = useRef<HTMLVideoElement | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const wheelDeltaRef = useRef(0)

  const isGhost = !video.videoUrl
  const isInteractive = !isGhost && !disablePlayback
  const chapters: Chapter[] = getChaptersForVideo(video.id)
  const { shouldShowIntro, introComplete, registerMedia, markMediaLoaded } = useIntroContext()
  const isMobile = useIsMobile()
  const pageVisible = usePageVisible()

  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)
  const [inView, setInView] = useState(false)
  // Whether the card is *currently* near the viewport. Unlike `inView` (which
  // stays true until the card is far away, to keep the player mounted), this toggles as the
  // card scrolls in and out so we can pause off-screen previews.
  const [isVisible, setIsVisible] = useState(false)
  const [isOnScreen, setIsOnScreen] = useState(false)
  const [isAhead, setIsAhead] = useState(false)
  const [hasRenderedFrame, setHasRenderedFrame] = useState(false)
  const hasRenderedFrameRef = useRef(false)
  hasRenderedFrameRef.current = hasRenderedFrame
  const [isPlaying, setIsPlaying] = useState(true)
  const [showPlayIcon, setShowPlayIcon] = useState(false)
  const [lastAction, setLastAction] = useState<'play' | 'pause'>('play')
  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([])
  const [currentQuality, setCurrentQuality] = useState(-1)
  // Keeps the page locked through trackpad momentum after a scroll-to-close.
  const [momentumGuard, setMomentumGuard] = useState(false)
  // Stay stacked above sibling cards until the collapse animation finishes,
  // otherwise the card morphs back *under* the cards that follow it.
  const [isCollapsing, setIsCollapsing] = useState(false)
  const prevExpandedRef = useRef(isExpanded)
  if (prevExpandedRef.current !== isExpanded) {
    prevExpandedRef.current = isExpanded
    // An instant (navigation) collapse snaps straight to the slot, so there's
    // no morph that could pass under sibling cards — no need to stay elevated.
    if (!isExpanded && !instant) setIsCollapsing(true)
  }
  const elevated = isExpanded || isCollapsing

  // Mount the HLS player as soon as the card nears the viewport so above-the-
  // fold previews all load in parallel (fastest first paint). Expanded or
  // preloaded (arrow-nav) cards always mount. Once started, stay mounted to
  // avoid reload churn while scrolling, until the card is far away.
  // While another video is open, a preview that hasn't painted yet steps aside
  // completely: it can't be paused mid-load, and a screenful of them would
  // starve the video being watched.
  const stepAside = backgrounded && !hasRenderedFrame
  const shouldMountPlayer =
    isInteractive && ((inView && !stepAside) || isExpanded || isCollapsing || preload)

  // A preview starts on the exact frame its thumbnail shows, so the still seems
  // to come alive instead of cutting to another picture. (Thumbnails sit on a
  // segment boundary, so this costs no extra data.) Not for cards that mount
  // to be watched, and not so late that it would loop right away.
  const thumbTime = thumbnailTime(video.thumbnailUrl)
  const previewStart = thumbTime < video.duration - 5 ? thumbTime : 0
  const startRef = useRef(0)
  // While it waits, the media is slightly zoomed in and eases back to 100%; the
  // video takes over mid-move, which hides the handover. Skipped for cards that
  // mount behind the intro: its pieces land on them pixel for pixel.
  const settleRef = useRef(true)
  const wasMountedRef = useRef(false)
  if (shouldMountPlayer !== wasMountedRef.current) {
    wasMountedRef.current = shouldMountPlayer
    if (shouldMountPlayer) {
      startRef.current = isExpanded || preload ? 0 : previewStart
      settleRef.current = !isExpanded && (!shouldShowIntro || introComplete)
    }
  }
  const placeholder = video.thumbnailUrl
    ? (placeholders as Record<string, { blur: string; washed: boolean }>)[video.thumbnailUrl.replace(MUX_IMAGE_HOST, '')]
    : undefined

  // Arrow-key neighbours rewind to the top and keep loading behind the modal,
  // so a switch starts at once (previews buffer around the thumbnail's frame,
  // not the beginning).
  const [neighbourReady, setNeighbourReady] = useState(false)
  useEffect(() => {
    if (!preload || !videoEl) return
    const timer = window.setTimeout(() => {
      playerRef.current?.restart()
      setNeighbourReady(true)
    }, NEIGHBOUR_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      setNeighbourReady(false)
    }
  }, [preload, videoEl])

  // Load the sharp rendition while expanded, or when queued as an arrow-nav
  // neighbour. Not on hover: every preview on screen still shares the connection
  // then, so the big segment arrives late and the video freezes. Opening pauses
  // the others. Not before the first frame either: a small segment shows
  // something much sooner. Exceptions that start sharp: neighbours (hidden, so
  // they have time) and deep links (waiting for a click anyway), but not a
  // neighbour reached by a quick arrow key before it painted.
  const reachedByArrowRef = useRef(false)
  if (!isExpanded) reachedByArrowRef.current = false
  else if (instant) reachedByArrowRef.current = true
  const startsSharp = startRef.current === 0 && !reachedByArrowRef.current
  const wantsHighRes =
    isInteractive && (isExpanded || preload) && (hasRenderedFrame || startsSharp)
  useEffect(() => {
    playerRef.current?.setUpscale(wantsHighRes)
  }, [wantsHighRes, videoEl])

  useEffect(() => {
    if (!isInteractive) return
    const el = slotRef.current
    if (!el) return
    let dwell: number | undefined
    let first = true
    const aheadObserver = new IntersectionObserver(
      (entries) => setIsAhead(entries[entries.length - 1].isIntersecting),
      { rootMargin: AHEAD_MARGIN },
    )
    const nearObserver = new IntersectionObserver(
      (entries) => {
        const near = entries[entries.length - 1].isIntersecting
        setIsVisible(near)
        // Scrolled past before painting: drop it, so it can't compete for
        // bandwidth with the cards now on screen; it re-queues as an ahead
        // card. (Unmounting is the safe way to cancel; stopLoad before the
        // manifest parses wedges hls.js.)
        if (!near && !hasRenderedFrameRef.current) setInView(false)
      },
      { rootMargin: '200px' },
    )
    const onScreenObserver = new IntersectionObserver((entries) => {
      const on = entries[entries.length - 1].isIntersecting
      setIsOnScreen(on)
      window.clearTimeout(dwell)
      if (on) {
        // Already on screen at mount (page load): start right away.
        if (first) setInView(true)
        else dwell = window.setTimeout(() => setInView(true), MOUNT_DWELL_MS)
      }
      first = false
    })
    onScreenObserver.observe(el)
    nearObserver.observe(el)
    aheadObserver.observe(el)
    return () => {
      window.clearTimeout(dwell)
      onScreenObserver.disconnect()
      nearObserver.disconnect()
      aheadObserver.disconnect()
    }
  }, [isInteractive])

  // Off screen but close: load the first segment when it's our turn, then hold
  // still (paused, fetching stopped) until scrolled into view.
  useEffect(() => {
    if (!isInteractive || !isAhead || isOnScreen || inView || backgrounded || !pageVisible) return
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const distance = () => {
      const rect = slotRef.current?.getBoundingClientRect()
      if (!rect) return Infinity
      return rect.top > 0 ? rect.top - window.innerHeight : -rect.bottom
    }
    return queueAhead(video.id, distance, () => setInView(true))
  }, [isInteractive, isAhead, isOnScreen, inView, backgrounded, pageVisible, video.id])
  useEffect(() => {
    if (!shouldMountPlayer || hasRenderedFrame) return
    return trackLoading(video.id, isOnScreen)
  }, [shouldMountPlayer, hasRenderedFrame, isOnScreen, video.id])

  // Stay mounted after scrolling away, until too many newer ones are.
  const evictableRef = useRef(false)
  evictableRef.current = !isAhead && !isExpanded && !isCollapsing && !preload
  useEffect(() => {
    if (!shouldMountPlayer) return
    keepMounted(video.id, () => {
      if (!evictableRef.current) return false
      setInView(false)
      return true
    })
  }, [shouldMountPlayer, isOnScreen, video.id])
  useEffect(() => {
    if (shouldMountPlayer) return () => forgetMounted(video.id)
  }, [shouldMountPlayer, video.id])

  // A grid preview should only run when it's actually worth running: on-screen,
  // in a foregrounded tab, and not hidden behind an open modal. Players stay
  // mounted to avoid reload churn, but otherwise we pause — without this a long
  // grid keeps every <video> it has ever shown looping at once (progressive
  // jank), and a backgrounded tab keeps decoding forever. The matching
  // `backgrounded` prop below also halts Mux fetching in these states, so an
  // idle tab streams ~nothing. Expanded cards are exempt — they're being watched.
  // A mounted preview only plays while it's worth it: on-screen, foregrounded
  // tab, not behind an open modal. Pausing is always safe (unlike stopLoad).
  const previewActive = isVisible && pageVisible && !backgrounded
  useEffect(() => {
    if (!videoEl || isExpanded) return
    if (previewActive) {
      videoEl.play().catch(() => {})
      return
    }
    videoEl.pause()
    // VideoPlayer autoplays on MANIFEST_PARSED. When a card mounts already
    // inactive (a deep link opens the modal on first paint), that fires after
    // this pause, so hold it paused until the card is active again.
    const hold = () => videoEl.pause()
    videoEl.addEventListener('play', hold)
    return () => videoEl.removeEventListener('play', hold)
  }, [videoEl, isExpanded, previewActive])

  // Grab the underlying <video> element once VideoPlayer has mounted.
  useEffect(() => {
    if (!shouldMountPlayer) return
    const el = playerRef.current?.getVideoElement() ?? null
    videoElRef.current = el
    setVideoEl(el)
    return () => {
      // Player unmounted: forget the element and bring the thumbnail back.
      videoElRef.current = null
      setVideoEl(null)
      setHasRenderedFrame(false)
    }
  }, [shouldMountPlayer, video.id])

  // Register on-screen previews with the intro so it can hold the reveal until
  // they've painted. Only matters during a first-visit intro.
  useEffect(() => {
    if (!shouldMountPlayer || !shouldShowIntro || introComplete) return
    registerMedia(video.id)
  }, [shouldMountPlayer, shouldShowIntro, introComplete, video.id, registerMedia])

  // Fade the thumbnail image once the video paints its first frame.
  useEffect(() => {
    if (!videoEl) return
    const mark = () => {
      setHasRenderedFrame(true)
      markMediaLoaded(video.id)
    }
    // Not while it's still on its way to the start frame, or the thumbnail
    // would fade to the wrong picture.
    const markIfAtStart = () => {
      if (videoEl.readyState < 2 || videoEl.seeking) return
      if (videoEl.currentTime >= startRef.current - 0.5) mark()
    }
    markIfAtStart()
    videoEl.addEventListener('loadeddata', markIfAtStart)
    videoEl.addEventListener('seeked', markIfAtStart)
    videoEl.addEventListener('playing', mark)
    return () => {
      videoEl.removeEventListener('loadeddata', markIfAtStart)
      videoEl.removeEventListener('seeked', markIfAtStart)
      videoEl.removeEventListener('playing', mark)
    }
  }, [videoEl, video.id, markMediaLoaded])

  // Mirror play/pause state for the expanded controls overlay.
  useEffect(() => {
    if (!videoEl) return
    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)
    videoEl.addEventListener('play', handlePlay)
    videoEl.addEventListener('pause', handlePause)
    setIsPlaying(!videoEl.paused)
    return () => {
      videoEl.removeEventListener('play', handlePlay)
      videoEl.removeEventListener('pause', handlePause)
    }
  }, [videoEl])

  // Analytics: a real "watch" (video_play) and "watched to the end"
  // (video_complete), scoped to the expanded player so grid-preview autoplay and
  // looping don't pollute the data. Each fires once per expand session; reset
  // when the card collapses so re-opening counts as a fresh watch.
  const playTrackedRef = useRef(false)
  const completeTrackedRef = useRef(false)
  useEffect(() => {
    if (!isExpanded) {
      playTrackedRef.current = false
      completeTrackedRef.current = false
      return
    }
    if (!videoEl) return

    const meta = {
      video_id: video.id,
      company: video.companySlug,
      slug: video.slug,
    }

    const handlePlay = () => {
      if (playTrackedRef.current) return
      playTrackedRef.current = true
      trackGoal(GOALS.videoPlay, meta)
    }

    // The player loops internally by seeking to 0 on `ended`, so `ended` is
    // unreliable here — detect completion when playback crosses ~98% instead.
    const handleTimeUpdate = () => {
      if (completeTrackedRef.current) return
      const { currentTime, duration } = videoEl
      if (!Number.isFinite(duration) || duration <= 0) return
      if (currentTime / duration >= 0.98) {
        completeTrackedRef.current = true
        trackGoal(GOALS.videoComplete, meta)
      }
    }

    videoEl.addEventListener('play', handlePlay)
    videoEl.addEventListener('timeupdate', handleTimeUpdate)
    // Catch the case where it's already playing the moment we expand.
    if (!videoEl.paused) handlePlay()
    return () => {
      videoEl.removeEventListener('play', handlePlay)
      videoEl.removeEventListener('timeupdate', handleTimeUpdate)
    }
  }, [isExpanded, videoEl, video.id, video.companySlug, video.slug])

  // Accumulate engaged watch-time for the future "Popular" ranking — the one
  // signal that can't be backfilled. Reports increments to /api/watch.
  useWatchTime(video, videoEl, isExpanded)

  // Opening via keyboard navigation swaps to a card that was looping off-screen
  // in the grid, so it "appears from nowhere" mid-playback. Restart it from the
  // top in that case. A direct click keeps its position so the morph from the
  // visible grid frame stays seamless. Don't rewind there: the beginning isn't
  // buffered, so the video would freeze full-screen until it loads (0.5-2.7s on
  // a 25Mbps line).
  useEffect(() => {
    if (!isExpanded || !instant) return
    const el = videoElRef.current
    if (!el) return
    // Neighbours prepare the beginning behind the modal. On a quick key press
    // it isn't there yet: carry on from the preview rather than freeze.
    const hasBeginning = el.buffered.length > 0 && el.buffered.start(0) < 0.5
    if (hasBeginning && el.currentTime > 0.2) el.currentTime = 0
    el.play().catch(() => {})
  }, [isExpanded, instant])

  // Handle Escape while expanded.
  useEffect(() => {
    if (!isExpanded) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isExpanded, onClose])

  // Lock page scroll while expanded — and keep it locked briefly after a
  // scroll-to-close so leftover trackpad momentum doesn't scroll the page.
  // handleSelect already locked at tap time; this keeps it held for the life
  // of the expansion and owns the release.
  useEffect(() => {
    if (!isExpanded && !momentumGuard) return
    lockScroll()
    return unlockScroll
  }, [isExpanded, momentumGuard])

  // Solo mode (see globals.css): once the open morph and the backdrop fade
  // have finished, stop painting the page behind the player.
  useEffect(() => {
    if (!isExpanded) return
    const root = document.documentElement
    const timer = window.setTimeout(() => {
      root.dataset.videoSolo = ''
    }, SOLO_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      delete root.dataset.videoSolo
    }
  }, [isExpanded])

  const togglePlay = useCallback(() => {
    if (!videoEl) return
    if (videoEl.paused) {
      videoEl.play().catch(() => {})
      setLastAction('play')
    } else {
      videoEl.pause()
      setLastAction('pause')
    }
    setShowPlayIcon(true)
    window.setTimeout(() => setShowPlayIcon(false), 500)
  }, [videoEl])

  // Spacebar toggles play/pause while expanded. Arrow navigation (see
  // use-expanded-video) already listens on `window`, but space previously only
  // worked after a click had focused the overlay button — natively activating
  // it. Handle it globally so it works the moment a video opens. Skip when an
  // interactive element is focused so we don't double-fire or hijack its space.
  useEffect(() => {
    if (!isExpanded) return
    const handleSpace = (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.code !== 'Space') return
      const target = event.target as HTMLElement | null
      if (target?.closest('button, a, input, select, textarea')) return
      event.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', handleSpace)
    return () => window.removeEventListener('keydown', handleSpace)
  }, [isExpanded, togglePlay])

  const handleQualityChange = useCallback((index: number) => {
    playerRef.current?.setQuality(index)
    setCurrentQuality(index)
  }, [])

  const handleSelect = useCallback(() => {
    // The intro overlay is pointer-events-none, so stray clicks during the
    // supercut would fall through and expand a card behind it — audio starts
    // with no video visible. Swallow selection until the intro is done.
    if (shouldShowIntro && !introComplete) return
    if (!isInteractive || isExpanded) return
    // Lock NOW, not a render later: on a phone the tap often lands mid-swipe,
    // and waiting for `isExpanded` let the page keep gliding behind the
    // opening video. The expansion effect takes ownership of the release.
    lockScroll()
    onSelect?.(video)
  }, [shouldShowIntro, introComplete, isInteractive, isExpanded, onSelect, video])

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // Only act as an "open this card" trigger when no modal is open. After
    // arrow-navigating away, this card collapses but keeps DOM focus — without
    // the `backgrounded` guard, Space would re-open it and yank the modal back
    // to the video you started on.
    if ((event.key === 'Enter' || event.key === ' ') && isInteractive && !isExpanded && !backgrounded) {
      event.preventDefault()
      handleSelect()
    }
  }

  // Vertical swipe / wheel to dismiss while expanded.
  const closeForVerticalGesture = useCallback((deltaX: number, deltaY: number) => {
    if (!isExpanded) return false
    if (Math.abs(deltaY) < SWIPE_CLOSE_THRESHOLD) return false
    if (Math.abs(deltaY) <= Math.abs(deltaX)) return false
    onClose?.()
    return true
  }, [isExpanded, onClose])

  const handleTouchStart = useCallback((event: TouchEvent<HTMLDivElement>) => {
    if (!isExpanded || event.touches.length !== 1) return
    const touch = event.touches[0]
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }, [isExpanded])

  const handleTouchMove = useCallback((event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current
    if (!start || event.touches.length !== 1) return
    const touch = event.touches[0]
    if (closeForVerticalGesture(touch.clientX - start.x, touch.clientY - start.y)) {
      touchStartRef.current = null
    }
  }, [closeForVerticalGesture])

  const handleTouchEnd = useCallback((event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current
    touchStartRef.current = null
    if (!start || event.changedTouches.length !== 1) return
    const touch = event.changedTouches[0]
    closeForVerticalGesture(touch.clientX - start.x, touch.clientY - start.y)
  }, [closeForVerticalGesture])

  // After a scroll-to-close, hold the scroll lock AND swallow the rest of the
  // gesture that closed it, so only the NEXT gesture scrolls the page. DOM
  // wheel events carry no phase info, so the stream is read by shape:
  //  1. Live finger: the threshold usually trips mid-swipe, and those deltas
  //     rise and fall arbitrarily. Swallow everything.
  //  2. Momentum: once deltas have decayed for a few events in a row, the
  //     finger is off the trackpad and the OS is coasting. From then on a
  //     rising delta can only be a fresh swipe, so release on it.
  // A quiet gap or a direction reversal also ends it, and the hard cap keeps a
  // pathological stream from holding the page. Runs independently of
  // `isExpanded` so it survives the close it triggers.
  const guardScrollMomentum = useCallback((direction: number) => {
    setMomentumGuard(true)
    const started = performance.now()
    let last = Infinity
    let decayRun = 0
    let idle = setTimeout(end, MOMENTUM_QUIET_MS)
    function end() {
      clearTimeout(idle)
      window.removeEventListener('wheel', swallow, true)
      setMomentumGuard(false)
    }
    function swallow(event: WheelEvent) {
      const mag = Math.abs(event.deltaY)
      const coasting = decayRun >= MOMENTUM_DECAY_RUN
      const freshSwipe = coasting && mag > last * 1.3 + 4
      const reversed = mag > 2 && Math.sign(event.deltaY) !== direction
      const sideways = Math.abs(event.deltaX) > mag
      if (freshSwipe || reversed || sideways || performance.now() - started > MOMENTUM_MAX_MS) {
        end()
        return
      }
      decayRun = mag <= last ? decayRun + 1 : 0
      last = mag
      event.preventDefault()
      clearTimeout(idle)
      idle = setTimeout(end, MOMENTUM_QUIET_MS)
    }
    window.addEventListener('wheel', swallow, { passive: false, capture: true })
  }, [])

  // Detect a vertical scroll-to-close gesture while expanded.
  useEffect(() => {
    if (!isExpanded) return
    let resetTimer: ReturnType<typeof setTimeout> | undefined

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return

      wheelDeltaRef.current += event.deltaY
      clearTimeout(resetTimer)
      resetTimer = setTimeout(() => { wheelDeltaRef.current = 0 }, WHEEL_RESET_MS)

      if (Math.abs(wheelDeltaRef.current) >= WHEEL_CLOSE_THRESHOLD) {
        wheelDeltaRef.current = 0
        guardScrollMomentum(Math.sign(event.deltaY))
        onClose?.()
      }
    }

    window.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      window.removeEventListener('wheel', onWheel)
      clearTimeout(resetTimer)
    }
  }, [isExpanded, onClose, guardScrollMomentum])

  // Phones pin the box to the top (chrome stacks below it); everywhere else it
  // stays optically centered in the viewport.
  const stackedMobile = isExpanded && isMobile

  const boxStyle: CSSProperties = {
    borderRadius: isExpanded ? 12 : 6,
    ...(isExpanded ? { width: expandedWidth(video.aspectRatio, isMobile) } : {}),
    ...(stackedMobile ? { top: MOBILE_TOP } : {}),
  }

  return (
    <article
      data-video-solo-keep={isExpanded ? '' : undefined}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
      className={`group relative ${isInteractive ? 'cursor-pointer' : ''} ${elevated ? 'z-[130]' : 'hover:z-20'} ${isExpanded ? 'pointer-events-none' : ''}`}
    >
      {/* Reserved grid slot — keeps layout stable while the box expands.
          data-supercut-media: the intro's pieces land on THIS 16:9 box, not
          the whole cell — the meta row below is not part of the video. */}
      <div ref={slotRef} data-supercut-media="true" className="relative aspect-video w-full">
        <motion.div
          ref={boxRef}
          layout
          transition={instant ? { duration: 0 } : SHARED_LAYOUT_TRANSITION}
          onLayoutAnimationComplete={() => { if (!isExpanded) setIsCollapsing(false) }}
          // Lift & pop on hover (collapsed only): a subtle scale composes with
          // the layout transform, while the shadow/ring are driven by CSS below.
          whileHover={isInteractive && !isExpanded ? { scale: 1.01 } : undefined}
          style={boxStyle}
          onTouchStartCapture={handleTouchStart}
          onTouchMoveCapture={handleTouchMove}
          onTouchEndCapture={handleTouchEnd}
          className={
            stackedMobile
              ? `fixed inset-x-0 z-[130] mx-auto ${aspectClass(video.aspectRatio)} overflow-hidden bg-surface isolate shadow-2xl pointer-events-auto`
              : isExpanded
                ? `fixed inset-0 z-[130] m-auto ${aspectClass(video.aspectRatio)} overflow-hidden bg-surface isolate shadow-2xl pointer-events-auto`
                : 'absolute inset-0 overflow-hidden bg-surface isolate transition-shadow duration-300 group-hover:shadow-[0_20px_60px_-15px_rgba(0,0,0,0.6),0_0_0_1px_rgba(0,0,0,0.2),inset_0_0_0_1px_rgba(255,255,255,0.28)]'
          }
        >
          {isGhost ? (
            <div className="absolute inset-0 bg-surface" />
          ) : disablePlayback ? (
            <img
              src={sizedThumbnail(video.thumbnailUrl, 960)}
              alt={video.title}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div
              className={`absolute inset-0 bg-cover bg-center ${
                !shouldMountPlayer
                  ? 'motion-safe:scale-[1.04]'
                  : settleRef.current
                    ? 'motion-safe:animate-settle'
                    : ''
              }`}
              style={placeholder ? { backgroundImage: `url(${placeholder.blur})` } : undefined}
            >
              <img
                // `loading` must precede `src`, or the fetch starts eagerly.
                loading={eagerThumbnail ? 'eager' : 'lazy'}
                decoding="async"
                src={sizedThumbnail(video.thumbnailUrl, 640)}
                alt=""
                aria-hidden="true"
                className={`absolute inset-0 z-20 h-full w-full object-cover transition-opacity duration-150 ${
                  hasRenderedFrame ? 'opacity-0' : 'opacity-100'
                }`}
                style={placeholder?.washed ? { filter: RANGE_FIX } : undefined}
              />
              {shouldMountPlayer && (
                <VideoPlayer
                  ref={playerRef}
                  src={video.videoUrl}
                  initialTime={startRef.current}
                  startMuted={!isExpanded}
                  expanded={isExpanded}
                  backgrounded={
                    // Only ever freeze loading AFTER the first frame has painted
                    // — calling stopLoad before the manifest parses leaves HLS.js
                    // stuck. Before paint, let it finish; after, stop fetching
                    // when off-screen, behind a modal, or in a backgrounded tab.
                    hasRenderedFrame &&
                    ((backgrounded && !neighbourReady) || (!isExpanded && !preload && (!isVisible || !pageVisible)))
                  }
                  onQualityLevelsChange={setQualityLevels}
                  className="absolute inset-0 z-10 !rounded-none"
                />
              )}
            </div>
          )}

          {/* Expanded chrome */}
          {isExpanded && (
            <>
              {/* Click-to-toggle overlay. On desktop it stops short of the
                  overlaid controls; on mobile those live outside the frame, so
                  the whole video surface is tappable. */}
              <button
                onClick={togglePlay}
                className={`absolute inset-x-0 top-0 z-30 w-full cursor-pointer bg-transparent ${
                  stackedMobile ? 'bottom-0' : 'bottom-20'
                }`}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
              />

              {/* Play/pause feedback */}
              {showPlayIcon && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                  transition={{ duration: 0.15 }}
                  className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none"
                >
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/60 flex items-center justify-center">
                    {lastAction === 'play' ? (
                      <PlayIcon className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
                    ) : (
                      <PauseIcon className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
                    )}
                  </div>
                </motion.div>
              )}

              {videoEl && !stackedMobile && (
                <PlayerControls
                  videoRef={videoElRef}
                  duration={video.duration}
                  chapters={chapters}
                  containerRef={boxRef}
                  qualityLevels={qualityLevels}
                  currentQuality={currentQuality}
                  onQualityChange={handleQualityChange}
                />
              )}
            </>
          )}
        </motion.div>

        {/* Mobile: title, transport, links and chapters all stack below the
            pinned video instead of competing for one row above it. */}
        {stackedMobile && videoEl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.2 }}
          >
            <MobilePlayerPanel
              video={video}
              videoRef={videoElRef}
              containerRef={boxRef}
              chapters={chapters}
              qualityLevels={qualityLevels}
              currentQuality={currentQuality}
              onQualityChange={handleQualityChange}
              onClose={onClose}
              top={mobilePanelTop(video.aspectRatio)}
            />
          </motion.div>
        )}

        {/* Title + actions — floats above the video frame, outside it */}
        {isExpanded && !stackedMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.2 }}
            className="fixed left-0 right-0 z-[130] flex justify-center pointer-events-none px-4"
            style={{ top: aboveChromeTop(video.aspectRatio) }}
          >
            <div
              data-idle-hide=""
              data-idle-pin=""
              className="flex items-center justify-between gap-3 -translate-y-full"
              style={{ width: chromeWidth(video.aspectRatio) }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-light text-white tracking-tight truncate rounded px-2 py-1 bg-black/45">{video.title}</h2>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-light text-white/70 tracking-tight rounded px-2 py-1 bg-black/45">{video.company}</span>
                  {/* Optical alignment: the smaller mono stats sit 2px low */}
                  <VideoMetrics sourceUrl={video.sourceUrl} className="translate-y-[2px]" />
                </div>
              </div>
              <div className="flex items-center gap-2 pointer-events-auto">
                {video.sourceUrl && (
                  <LiquidGlass tint="rgba(0,0,0,0.28)">
                    <a
                      href={video.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        event.stopPropagation()
                        trackGoal(GOALS.outboundPost, {
                          video_id: video.id,
                          company: video.companySlug,
                          slug: video.slug,
                        })
                      }}
                      className="h-7 px-3 text-xs rounded-full text-white bg-white/0 hover:bg-white/[0.12] inline-flex items-center justify-center font-medium transition-colors"
                    >
                      View on {platformName(video.sourceUrl)}
                    </a>
                  </LiquidGlass>
                )}
                {video.websiteUrl && (
                  <LiquidGlass tint="rgba(0,0,0,0.28)">
                    <a
                      href={video.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        event.stopPropagation()
                        trackGoal(GOALS.outboundVisit, {
                          video_id: video.id,
                          company: video.companySlug,
                          slug: video.slug,
                        })
                      }}
                      className="h-7 px-3 text-xs rounded-full text-white bg-white/0 hover:bg-white/[0.12] inline-flex items-center justify-center font-medium transition-colors"
                    >
                      Visit
                    </a>
                  </LiquidGlass>
                )}
                <LiquidGlass tint="rgba(0,0,0,0.28)">
                  <button
                    onClick={(event) => {
                      event.stopPropagation()
                      onClose?.()
                    }}
                    className="w-7 h-7 rounded-full text-white bg-white/0 hover:bg-white/[0.12] inline-flex items-center justify-center transition-colors"
                    aria-label="Close video"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </LiquidGlass>
              </div>
            </div>
          </motion.div>
        )}

        {/* Quiet email capture in the letterbox space below the frame.
            Desktop only — the stacked mobile panel already fills that space. */}
        {isExpanded && !stackedMobile && videoEl && (
          <PlayerEmailCapture top={belowChromeTop(video.aspectRatio)} />
        )}

      </div>

      {/* Info below card — hidden while expanded so it doesn't float above the backdrop */}
      <div className={`flex items-center justify-between gap-2 pt-[14px] pb-1.5 ${isExpanded ? 'invisible' : ''}`}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CompanyLink
            company={video.company}
            companySlug={video.companySlug}
            onClick={(e) => e.stopPropagation()}
            className="text-xs text-muted shrink-0 hover:text-foreground transition-colors"
          />
          <span className="text-xs text-foreground truncate">{video.title}</span>
        </div>
        {isGhost ? (
          <span className="text-xs text-muted shrink-0 font-mono">Soon</span>
        ) : (
          <VideoMetrics sourceUrl={video.sourceUrl} variant="inline" />
        )}
      </div>
    </article>
  )
})

'use client'

import { useEffect, useId, useMemo, useRef } from 'react'
import { animate, useMotionValue, useSpring, type MotionValue } from 'framer-motion'
import { HEADER_LIGHT, markSvg } from '@/lib/brand-mark'
import { useVideoModalOpen } from '@/hooks/use-video-modal-open'

// The light is a small character. It doesn't track the cursor like a turret;
// it holds, then glances, with the classic animation principles doing the
// work at a scale small enough to stay quiet in the header:
// - overlapping action: the fixture leads, the beam follows, the floor pool
//   drags behind and settles last (three springs, stiff to loose)
// - anticipation: a glance starts with a tiny move the other way
// - blinks: the light dims for a beat now and then, and often when it
//   changes where it's looking, like an animated eye
// - squash and stretch: hovering it makes it hop (pool squashes, then
//   stretches, beam shortens then lengthens)
const MAX_AIM_DEG = 11
const AIM_GAIN = 0.45 // cursor angle -> light angle; the light only leans
const GLANCE_MIN_DEG = 2.5 // hold still until the cursor asks for this much
const GLANCE_GAP_MS = 220 // at most one glance per this long
const ANTICIPATION_MS = 90
const IDLE_AFTER_MS = 4000
const FIXTURE_SPRING = { stiffness: 320, damping: 22 }
const BEAM_SPRING = { stiffness: 200, damping: 17 }
const POOL_SPRING = { stiffness: 110, damping: 11 }
const { cx, pivotY, apertureY, floorY } = HEADER_LIGHT
const PIVOT_TO_APERTURE = apertureY - pivotY
const BEAM_DROP = floorY - apertureY

// Idle beats when nobody is pointing: [angle | 'blink', hold ms].
type Beat = [number | 'blink', number]
const IDLE_SCRIPTS: Beat[][] = [
  [[-8, 1600], [0, 700]],
  [['blink', 220], [9, 1000], [4, 450], [9, 1000], [0, 700]],
  [[-6, 900], ['blink', 220], [7, 1300], [0, 700]],
  [['blink', 260], ['blink', 400]],
]

interface LowkeyLightProps {
  className?: string
  /** Pixel size of the square mark. */
  size?: number
  /**
   * Off: the fixture is dark and no light falls. Flipping to on plays the
   * switch-on (lens flickers, beam drops, floor pool blooms), then the beam
   * holds steady, glancing toward the cursor or looking around when idle. No
   * endless breathe: an opacity loop on SVG children can't be composited, so
   * it cost a main-thread frame on every display refresh. The header flips
   * this when the intro completes.
   */
  on?: boolean
}

// Scoped to [data-lk-light] so multiple instances share one rule set. Static
// renders of the same SVG (favicon, OG) ignore these classes and show the
// light on; only data-on="false" switches it off.
const STYLES = `
[data-lk-light] svg{display:block;width:100%;height:100%;overflow:visible}
[data-lk-light] .lk-beam{transform-box:fill-box;transform-origin:50% 0}
[data-lk-light] .lk-lit,[data-lk-light] .lk-halo,[data-lk-light] .lk-beam,[data-lk-light] .lk-pool{transition:opacity .25s ease}
[data-lk-light][data-on="false"] .lk-lit,[data-lk-light][data-on="false"] .lk-halo,
[data-lk-light][data-on="false"] .lk-beam,[data-lk-light][data-on="false"] .lk-pool{opacity:0}
[data-lk-light][data-on="true"] .lk-lit{animation:lk-flicker .9s linear both}
[data-lk-light][data-on="true"] .lk-halo{animation:lk-flicker .9s linear both}
[data-lk-light][data-on="true"] .lk-beam{animation:lk-drop .8s .35s cubic-bezier(.23,1,.32,1) both}
[data-lk-light][data-on="true"] .lk-pool{animation:lk-bloom .9s .6s cubic-bezier(.23,1,.32,1) both}
@keyframes lk-flicker{0%{opacity:0}9%{opacity:.85}15%{opacity:.1}26%{opacity:1}33%{opacity:.45}44%,100%{opacity:1}}
@keyframes lk-drop{from{opacity:0;transform:scaleY(.15)}to{opacity:1;transform:scaleY(1)}}
@keyframes lk-bloom{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
  [data-lk-light] .lk-lit,[data-lk-light] .lk-halo,[data-lk-light] .lk-beam,[data-lk-light] .lk-pool{animation:none!important}
}`

export function LowkeyLight({ className = '', size = 56, on = true }: LowkeyLightProps) {
  // useId yields ":r0:"-style ids; strip the colons so they're valid in url(#…).
  const id = `lk${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // Memoize the props object itself: React 19 rewrites innerHTML whenever it
  // gets a new dangerouslySetInnerHTML object, and the header re-renders on
  // every intro phase, which would rebuild the SVG and restart its animations.
  const html = useMemo(() => ({ __html: markSvg('header', { id }) }), [id])
  const rootRef = useRef<HTMLSpanElement>(null)
  const target = useMotionValue(0)
  const fixture = useSpring(target, FIXTURE_SPRING)
  const beam = useSpring(target, BEAM_SPRING)
  const pool = useSpring(target, POOL_SPRING)
  const blink = useMotionValue(0) // 0 open .. 1 closed
  const squash = useMotionValue(0) // + squash, - stretch
  // Covered by a video modal: stop glancing and blinking. Each glance runs
  // springs on the rAF loop, which would wake the main thread every frame
  // behind the player for a light nobody can see.
  const covered = useVideoModalOpen()

  // Draw: one rAF-batched write per frame from all five motion values.
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = 0
      // Look nodes up per frame instead of caching them, so a re-render that
      // replaces the SVG can never leave the aim writing to detached nodes.
      const root = rootRef.current
      if (!root) return
      const fixtureEl = root.querySelector('.lk-aim-fixture')
      const beamEl = root.querySelector('.lk-aim-beam')
      const poolEl = root.querySelector('.lk-aim-pool')
      const lensEls = root.querySelectorAll('.lk-aim-lens')
      const rad = (d: number) => (d * Math.PI) / 180
      const sq = squash.get()
      const bl = blink.get()

      const tilt = -fixture.get() * 0.7 + sq * 4
      const tiltRad = rad(tilt)
      const emitterX = cx - Math.sin(tiltRad) * PIVOT_TO_APERTURE
      const emitterY = pivotY + Math.cos(tiltRad) * PIVOT_TO_APERTURE
      const beamSy = 1 - sq * 0.08
      const poolY = emitterY + BEAM_DROP * beamSy
      const poolRad = rad(pool.get())
      const speed = Math.min(Math.abs(pool.getVelocity()) / 90, 1)
      const dx = Math.tan(poolRad) * BEAM_DROP * beamSy
      const sx = (1 / Math.cos(poolRad)) * (1 + speed * 0.1) * (1 + sq * 0.18)
      const sy = (1 - speed * 0.08) * (1 - sq * 0.25)

      fixtureEl?.setAttribute('transform', `rotate(${tilt} ${cx} ${pivotY})`)
      beamEl?.setAttribute('transform', `translate(${emitterX} ${emitterY}) skewX(${beam.get()}) scale(1 ${beamSy}) translate(${-cx} ${-apertureY})`)
      beamEl?.setAttribute('opacity', String(1 - bl * 0.5))
      poolEl?.setAttribute('transform', `translate(${emitterX + dx} ${poolY}) scale(${sx} ${sy}) translate(${-cx} ${-floorY})`)
      poolEl?.setAttribute('opacity', String(1 - bl * 0.35))
      lensEls.forEach((l) => l.setAttribute('opacity', String(1 - bl * 0.85)))
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw)
    }
    draw()
    const unsubs = [fixture, beam, pool, blink, squash].map((mv: MotionValue<number>) => mv.on('change', schedule))
    return () => {
      cancelAnimationFrame(raf)
      unsubs.forEach((u) => u())
    }
  }, [fixture, beam, pool, blink, squash])

  // Behaviour: glance at the cursor, blink, hop on hover, idle when alone.
  useEffect(() => {
    if (!on || covered) {
      target.set(0)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let cancelled = false
    let committed = 0
    let desired = 0
    let lastGlance = 0
    let lastPointer = 0
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t)
        if (!cancelled) fn()
      }, ms)
      timers.add(t)
      return t
    }
    const wait = (ms: number) => new Promise<void>((r) => later(r, ms))

    // Blinks need air around them; back-to-back ones read as a flicker.
    let lastBlink = 0
    const doBlink = (double = false) => {
      if (Date.now() - lastBlink < 900) return
      lastBlink = Date.now()
      animate(blink, [0, 1, 0], { duration: 0.2, times: [0, 0.35, 1], ease: 'easeInOut' })
      if (double) later(() => animate(blink, [0, 1, 0], { duration: 0.18, times: [0, 0.35, 1] }), 260)
    }

    let anticipation: ReturnType<typeof setTimeout> | undefined
    const glance = (deg: number, blinkChance = 0.35) => {
      const delta = deg - committed
      committed = deg
      lastGlance = Date.now()
      if (anticipation) {
        clearTimeout(anticipation)
        timers.delete(anticipation)
      }
      if (Math.abs(delta) > 5 && Math.random() < blinkChance) doBlink()
      if (Math.abs(delta) > 3.5) {
        target.set(target.get() - Math.sign(delta) * Math.min(Math.abs(delta) * 0.18, 2))
        anticipation = later(() => target.set(deg), ANTICIPATION_MS)
      } else {
        target.set(deg)
      }
    }

    const hop = () => {
      doBlink()
      later(() => animate(squash, [0, 1, -0.7, 0.3, -0.1, 0], { duration: 0.7, ease: 'easeInOut' }), 110)
    }

    // Natural blink rhythm, independent of looking.
    const blinkLoop = () => {
      later(() => {
        doBlink(Math.random() < 0.25)
        blinkLoop()
      }, 4500 + Math.random() * 5000)
    }
    blinkLoop()

    let idleTimer: ReturnType<typeof setTimeout> | undefined
    const idle = async () => {
      while (!cancelled && Date.now() - lastPointer >= IDLE_AFTER_MS) {
        const script = IDLE_SCRIPTS[Math.floor(Math.random() * IDLE_SCRIPTS.length)]
        for (const [beat, hold] of script) {
          if (cancelled || Date.now() - lastPointer < IDLE_AFTER_MS) return
          if (beat === 'blink') doBlink()
          else glance(beat, 0.5)
          await wait(hold)
        }
        await wait(3000 + Math.random() * 4000)
      }
    }
    const scheduleIdle = (ms = IDLE_AFTER_MS) => {
      if (idleTimer) {
        clearTimeout(idleTimer)
        timers.delete(idleTimer)
      }
      idleTimer = later(idle, ms)
    }

    // The cursor sets where the light wants to look; it only glances when
    // that's moved far enough, then settles the last bit once the cursor rests.
    let restTimer: ReturnType<typeof setTimeout> | undefined
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = rootRef.current?.getBoundingClientRect()
      if (!r) return
      lastPointer = Date.now()
      const fx = r.left + r.width / 2
      const fy = r.top + r.height * (apertureY / 32)
      const deg = (Math.atan2(e.clientX - fx, Math.max(e.clientY - fy, 120)) * 180) / Math.PI
      desired = Math.max(-MAX_AIM_DEG, Math.min(MAX_AIM_DEG, deg * AIM_GAIN))
      if (Math.abs(desired - committed) > GLANCE_MIN_DEG && Date.now() - lastGlance > GLANCE_GAP_MS) glance(desired)
      if (restTimer) {
        clearTimeout(restTimer)
        timers.delete(restTimer)
      }
      restTimer = later(() => {
        if (Math.abs(desired - committed) > 0.5) glance(desired)
      }, 180)
      scheduleIdle()
    }
    const onLeave = () => {
      glance(0)
      scheduleIdle()
    }

    // Let the switch-on finish before the first look.
    scheduleIdle(1800)
    const root = rootRef.current
    root?.addEventListener('pointerenter', hop)
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      root?.removeEventListener('pointerenter', hop)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [on, covered, target, blink, squash])

  return (
    <>
      <style href="lowkey-light" precedence="default">{STYLES}</style>
      <span
        ref={rootRef}
        data-lk-light=""
        data-on={on ? 'true' : 'false'}
        className={`inline-block ${className}`}
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={html}
      />
    </>
  )
}

'use client'

import { useEffect, useId, useMemo, useRef } from 'react'
import { animate, useMotionValue, useSpring, type MotionValue } from 'framer-motion'
import { BEAM, markSvg } from '@/lib/brand-mark'

// The light is a small character. It doesn't track the cursor like a turret;
// it holds, then glances, with the classic animation principles doing the
// work at a scale small enough to stay quiet in the header:
// - overlapping action: the lens leads, the beam follows, the floor pool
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
const LENS_SPRING = { stiffness: 320, damping: 22 }
const BEAM_SPRING = { stiffness: 200, damping: 17 }
const POOL_SPRING = { stiffness: 110, damping: 11 }
const DROP = BEAM.floor - BEAM.top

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
   * breathes slowly, glancing toward the cursor or looking around when idle. The
   * header flips this when the intro completes.
   */
  on?: boolean
  /**
   * Set the "lowkey" wordmark under the light, standing in its floor pool. The
   * light paints it live: brightest under the pool, falling off into shade at
   * the edges, following the pool as it moves and dimming when it blinks.
   */
  wordmark?: boolean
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
[data-lk-light][data-on="true"] .lk-beam{animation:lk-drop .8s .35s cubic-bezier(.23,1,.32,1) both,lk-breathe 7s 1.6s ease-in-out infinite}
[data-lk-light][data-on="true"] .lk-pool{animation:lk-bloom .9s .6s cubic-bezier(.23,1,.32,1) both,lk-breathe 7s 1.6s ease-in-out infinite}
[data-lk-lockup]{display:inline-flex;flex-direction:column;align-items:center}
/* Wordmark: small and almost lost in the dark; only the pool's hot spot
   brings it out. Hard falloff from a near-white core to near-black shade, plus
   a warm spill on the floor around it (::before) that moves with the pool. */
[data-lk-word]{position:relative;display:block;font-family:var(--font-kanit),sans-serif;font-weight:700;line-height:1;letter-spacing:.02em;
  color:transparent;-webkit-background-clip:text;background-clip:text;background-color:#0F0E0D;
  background-image:radial-gradient(ellipse calc(var(--lk-sx,1) * 30%) 190% at calc(50% + var(--lk-x,0px)) 30%,
    rgba(255,250,240,var(--lk-i,0)) 0%, rgba(255,240,214,var(--lk-i,0)) 38%, rgba(232,196,140,calc(var(--lk-i,0) * .5)) 62%, rgba(150,110,70,calc(var(--lk-i,0) * .12)) 82%, transparent 100%);
  filter:drop-shadow(0 0 1.5px rgba(255,226,180,calc(var(--lk-i,0) * .35)))}
[data-lk-word]::before{content:'';position:absolute;z-index:-1;left:50%;top:50%;width:220%;height:260%;pointer-events:none;
  transform:translate(calc(-50% + var(--lk-x,0px)),-50%) scaleX(var(--lk-sx,1));
  background:radial-gradient(ellipse 22% 20% at 50% 50%, rgba(243,212,160,calc(var(--lk-i,0) * .1)), transparent 70%)}
@keyframes lk-flicker{0%{opacity:0}9%{opacity:.85}15%{opacity:.1}26%{opacity:1}33%{opacity:.45}44%,100%{opacity:1}}
@keyframes lk-drop{from{opacity:0;transform:scaleY(.15)}to{opacity:1;transform:scaleY(1)}}
@keyframes lk-bloom{from{opacity:0}to{opacity:1}}
@keyframes lk-breathe{0%,100%{opacity:1}50%{opacity:.8}}
@media (prefers-reduced-motion:reduce){
  [data-lk-light] .lk-lit,[data-lk-light] .lk-halo,[data-lk-light] .lk-beam,[data-lk-light] .lk-pool{animation:none!important}
}`

export function LowkeyLight({ className = '', size = 44, on = true, wordmark = false }: LowkeyLightProps) {
  // useId yields ":r0:"-style ids; strip the colons so they're valid in url(#…).
  const id = `lk${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // Memoize the props object itself: React 19 rewrites innerHTML whenever it
  // gets a new dangerouslySetInnerHTML object, and the header re-renders on
  // every intro phase, which would rebuild the SVG and restart its animations.
  const html = useMemo(() => ({ __html: markSvg('glow', { id }) }), [id])
  const rootRef = useRef<HTMLSpanElement>(null)
  const target = useMotionValue(0)
  const lens = useSpring(target, LENS_SPRING)
  const beam = useSpring(target, BEAM_SPRING)
  const pool = useSpring(target, POOL_SPRING)
  const blink = useMotionValue(0) // 0 open .. 1 closed
  const squash = useMotionValue(0) // + squash, - stretch
  const power = useMotionValue(0) // how much light reaches the wordmark
  const wordRef = useRef<HTMLSpanElement>(null)

  // Draw: one rAF-batched write per frame from all five motion values.
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = 0
      // Look nodes up per frame instead of caching them, so a re-render that
      // replaces the SVG can never leave the aim writing to detached nodes.
      const root = rootRef.current
      if (!root) return
      const beamEl = root.querySelector('.lk-aim-beam')
      const poolEl = root.querySelector('.lk-aim-pool')
      const lensEls = root.querySelectorAll('.lk-aim-lens')
      const rad = (d: number) => (d * Math.PI) / 180
      const sq = squash.get()
      const bl = blink.get()

      const beamSy = 1 - sq * 0.08
      const floorY = BEAM.top + DROP * beamSy
      const poolRad = rad(pool.get())
      const speed = Math.min(Math.abs(pool.getVelocity()) / 90, 1)
      const dx = Math.tan(poolRad) * DROP * beamSy
      const sx = (1 / Math.cos(poolRad)) * (1 + speed * 0.1) * (1 + sq * 0.18)
      const sy = (1 - speed * 0.08) * (1 - sq * 0.25)

      beamEl?.setAttribute('transform', `translate(${BEAM.cx} ${BEAM.top}) skewX(${beam.get()}) scale(1 ${beamSy}) translate(${-BEAM.cx} ${-BEAM.top})`)
      beamEl?.setAttribute('opacity', String(1 - bl * 0.5))
      poolEl?.setAttribute('transform', `translate(${BEAM.cx + dx} ${floorY}) scale(${sx} ${sy}) translate(${-BEAM.cx} ${-BEAM.floor})`)
      poolEl?.setAttribute('opacity', String(1 - bl * 0.35))
      const word = wordRef.current
      if (word) {
        const unit = size / 32
        word.style.setProperty('--lk-x', `${(dx * unit).toFixed(2)}px`)
        word.style.setProperty('--lk-sx', (sx * (1 - speed * 0.05)).toFixed(3))
        word.style.setProperty('--lk-i', (power.get() * (1 - bl * 0.4) * (1 - sq * 0.12)).toFixed(3))
      }
      lensEls.forEach((l) => {
        l.setAttribute('transform', `translate(${Math.sin(rad(lens.get())) * 0.9} ${sq * 0.25})`)
        l.setAttribute('opacity', String(1 - bl * 0.85))
      })
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw)
    }
    draw()
    const unsubs = [lens, beam, pool, blink, squash, power].map((mv: MotionValue<number>) => mv.on('change', schedule))
    return () => {
      cancelAnimationFrame(raf)
      unsubs.forEach((u) => u())
    }
  }, [lens, beam, pool, blink, squash, power, size])

  // The wordmark's light comes up with the floor pool's bloom (CSS lk-bloom:
  // .6s delay, .9s) and goes dark when the light is off.
  useEffect(() => {
    if (!on) {
      power.set(0)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      power.set(1)
      return
    }
    const a = animate(power, 1, { delay: 0.6, duration: 0.9, ease: [0.23, 1, 0.32, 1] })
    return () => a.stop()
  }, [on, power])

  // Behaviour: glance at the cursor, blink, hop on hover, idle when alone.
  useEffect(() => {
    if (!on) {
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
      const fy = r.top + r.height * (BEAM.top / 32)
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
  }, [on, target, blink, squash])

  const light = (cls: string) => (
    <span
      ref={rootRef}
      data-lk-light=""
      data-on={on ? 'true' : 'false'}
      className={`inline-block ${cls}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={html}
    />
  )

  return (
    <>
      <style href="lowkey-light" precedence="default">{STYLES}</style>
      {wordmark ? (
        <span data-lk-lockup="" className={className}>
          {light('')}
          {/* Stands in the pool: its cap line sits just above the pool's centre. */}
          <span
            ref={wordRef}
            data-lk-word=""
            style={{ fontSize: size * 0.3, marginTop: -size * 0.24 }}
          >
            lowkey
          </span>
        </span>
      ) : (
        light(className)
      )}
    </>
  )
}

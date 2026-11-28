'use client'

import { useEffect, useId, useMemo, useRef } from 'react'
import { useMotionValue, useSpring } from 'framer-motion'
import { BEAM, markSvg } from '@/lib/brand-mark'

// Aim: the beam pivots at the fixture and its floor pool follows the cursor,
// on an underdamped spring so it overshoots and settles like it has weight.
// Without a pointer (touch, or idle for a while) it looks around on its own.
const MAX_AIM_DEG = 26
const IDLE_AFTER_MS = 3500
const SPRING = { stiffness: 180, damping: 12.5, mass: 0.9 }
const DROP = BEAM.floor - BEAM.top

// Idle "curious" beats: [angle in degrees, hold in ms]. Small opposite moves
// before big ones are anticipation; the quick back-and-forth is a double-take.
const IDLE_SCRIPTS: Array<Array<[number, number]>> = [
  [[4, 140], [-22, 1300], [0, 500]],
  [[-4, 140], [24, 900], [8, 160], [24, 1100], [0, 500]],
  [[-18, 700], [18, 900], [0, 500]],
  [[3, 120], [-12, 260], [-24, 1400], [0, 500]],
]

// Hovering the light itself: it notices you and wags, a quick decaying wiggle.
const WIGGLE: Array<[number, number]> = [[-22, 200], [20, 210], [-13, 200], [7, 190], [0, 250]]

interface LowkeyLightProps {
  className?: string
  /** Pixel size of the square mark. */
  size?: number
  /**
   * Off: the fixture is dark and no light falls. Flipping to on plays the
   * switch-on (lens flickers, beam drops, floor pool blooms), then the beam
   * breathes slowly, aiming at the cursor or looking around when idle. The
   * header flips this when the intro completes.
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
[data-lk-light][data-on="true"] .lk-beam{animation:lk-drop .8s .35s cubic-bezier(.23,1,.32,1) both,lk-breathe 7s 1.6s ease-in-out infinite}
[data-lk-light][data-on="true"] .lk-pool{animation:lk-bloom .9s .6s cubic-bezier(.23,1,.32,1) both,lk-breathe 7s 1.6s ease-in-out infinite}
[data-lk-light][data-on="true"]:hover .lk-beam,[data-lk-light][data-on="true"]:hover .lk-pool{filter:brightness(1.2)}
@keyframes lk-flicker{0%{opacity:0}9%{opacity:.85}15%{opacity:.1}26%{opacity:1}33%{opacity:.45}44%,100%{opacity:1}}
@keyframes lk-drop{from{opacity:0;transform:scaleY(.15)}to{opacity:1;transform:scaleY(1)}}
@keyframes lk-bloom{from{opacity:0}to{opacity:1}}
@keyframes lk-breathe{0%,100%{opacity:1}50%{opacity:.8}}
@media (prefers-reduced-motion:reduce){
  [data-lk-light] .lk-lit,[data-lk-light] .lk-halo,[data-lk-light] .lk-beam,[data-lk-light] .lk-pool{animation:none!important}
}`

export function LowkeyLight({ className = '', size = 44, on = true }: LowkeyLightProps) {
  // useId yields ":r0:"-style ids; strip the colons so they're valid in url(#…).
  const id = `lk${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // Memoize the props object itself: React 19 rewrites innerHTML whenever it
  // gets a new dangerouslySetInnerHTML object, and the header re-renders on
  // every intro phase, which would rebuild the SVG and restart its animations.
  const html = useMemo(() => ({ __html: markSvg('glow', { id }) }), [id])
  const rootRef = useRef<HTMLSpanElement>(null)
  const target = useMotionValue(0)
  const angle = useSpring(target, SPRING)

  // Apply the spring to the SVG: skew the beam about the fixture, slide the
  // pool to where the beam lands (stretched by off-axis angle, squashed by
  // speed), and nudge the lens toward the look direction like a gimbal.
  useEffect(() => {
    const apply = (deg: number) => {
      // Look the nodes up each frame instead of caching them, so a re-render
      // that replaces the SVG can never leave the aim writing to detached nodes.
      const root = rootRef.current
      if (!root) return
      const beam = root.querySelector('.lk-aim-beam')
      const pool = root.querySelector('.lk-aim-pool')
      const lenses = root.querySelectorAll('.lk-aim-lens')
      const rad = (deg * Math.PI) / 180
      const dx = Math.tan(rad) * DROP
      const speed = Math.min(Math.abs(angle.getVelocity()) / 220, 1)
      const sx = (1 / Math.cos(rad)) * (1 + speed * 0.14)
      const sy = 1 - speed * 0.12
      beam?.setAttribute('transform', `translate(${BEAM.cx} ${BEAM.top}) skewX(${deg}) translate(${-BEAM.cx} ${-BEAM.top})`)
      pool?.setAttribute('transform', `translate(${BEAM.cx + dx} ${BEAM.floor}) scale(${sx} ${sy}) translate(${-BEAM.cx} ${-BEAM.floor})`)
      lenses.forEach((l) => l.setAttribute('transform', `translate(${Math.sin(rad) * 0.7} 0)`))
    }
    apply(angle.get())
    return angle.on('change', apply)
  }, [angle])

  // Drive the target: follow the pointer, fall back to idle looking around.
  useEffect(() => {
    if (!on) {
      target.set(0)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let lastPointer = 0
    let idleTimer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    let wiggling = false
    let lastAim = 0

    const aimAt = (x: number, y: number) => {
      const r = rootRef.current?.getBoundingClientRect()
      if (!r) return
      const fx = r.left + r.width / 2
      const fy = r.top + r.height * (BEAM.top / 32)
      // Keep a minimum drop so a cursor level with the logo doesn't swing it flat.
      const deg = (Math.atan2(x - fx, Math.max(y - fy, 120)) * 180) / Math.PI
      lastAim = Math.max(-MAX_AIM_DEG, Math.min(MAX_AIM_DEG, deg))
      if (!wiggling) target.set(lastAim)
    }

    const wiggle = async () => {
      if (wiggling) return
      wiggling = true
      for (const [deg, hold] of WIGGLE) {
        if (cancelled) return
        target.set(lastAim + deg)
        await new Promise((r) => setTimeout(r, hold))
      }
      wiggling = false
      if (!cancelled) target.set(lastAim)
    }

    const runIdle = async () => {
      while (!cancelled && Date.now() - lastPointer >= IDLE_AFTER_MS) {
        const script = IDLE_SCRIPTS[Math.floor(Math.random() * IDLE_SCRIPTS.length)]
        for (const [deg, hold] of script) {
          if (cancelled || Date.now() - lastPointer < IDLE_AFTER_MS) return
          target.set(deg)
          await new Promise((r) => (idleTimer = setTimeout(r, hold)))
        }
        await new Promise((r) => (idleTimer = setTimeout(r, 3000 + Math.random() * 4000)))
      }
    }

    const scheduleIdle = () => {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(runIdle, IDLE_AFTER_MS)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      lastPointer = Date.now()
      aimAt(e.clientX, e.clientY)
      scheduleIdle()
    }
    const onLeave = () => {
      target.set(0)
      scheduleIdle()
    }

    // Let the switch-on finish before the first look.
    idleTimer = setTimeout(runIdle, 1800)
    const root = rootRef.current
    root?.addEventListener('pointerenter', wiggle)
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      cancelled = true
      clearTimeout(idleTimer)
      root?.removeEventListener('pointerenter', wiggle)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [on, target])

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

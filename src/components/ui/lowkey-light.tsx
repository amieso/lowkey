'use client'

import { useId, useMemo } from 'react'
import { markSvg } from '@/lib/brand-mark'

interface LowkeyLightProps {
  className?: string
  /** Pixel size of the square mark. */
  size?: number
  /**
   * Off: the fixture is dark and no light falls. Flipping to on plays the
   * switch-on (lens flickers, beam drops, floor pool blooms), then the beam
   * breathes slowly. The header flips this when the intro completes.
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
  const svg = useMemo(() => markSvg('glow', { id }), [id])

  return (
    <>
      <style href="lowkey-light" precedence="default">{STYLES}</style>
      <span
        data-lk-light=""
        data-on={on ? 'true' : 'false'}
        className={`inline-block ${className}`}
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </>
  )
}

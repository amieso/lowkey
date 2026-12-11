// The Lowkey mark casts a warm light onto the floor.
//
// The header component renders its variant inline.
// `npm run brand` rasterizes the static variants into the favicon, apple
// icon, email logo and OG image.
//
// Variants:
// - 'header' — hanging light with a muted beam on a 32-unit grid.
// - 'glow'  — recessed light on a 32-unit grid; for dark backgrounds.
// - 'tile'  — the glow inside a dark rounded tile; carries its own background
//             so it reads on light and dark (email, app icons). `bleed` drops
//             the rounding for platforms that mask the icon themselves.
// - 'small' — blur-free cut on a 16-unit grid for 16–32px favicons, where
//             soft blur and thin rims turn to mud.
//
// Animatable parts carry classes (lk-lit, lk-halo, lk-beam, lk-pool) that
// LowkeyLight drives with CSS; static renders ignore them and show the light on.
// The lk-aim-* wrappers take the aim transforms (set as SVG attributes from
// JS) so they never fight the CSS animations on the inner groups.

/** Beam geometry, shared with the aiming code in LowkeyLight. */
export const BEAM = { cx: 16, top: 8.3, floor: 25.6 }

export type MarkVariant = 'header' | 'glow' | 'tile' | 'small'

export interface MarkOptions {
  /** Prefix for gradient/filter ids; must be unique per inline instance. */
  id?: string
  /** Tile variant only: square, unrounded background (apple-icon). */
  bleed?: boolean
  /** Rendered width/height attributes. Omit for a fluid SVG. */
  size?: number
}

const WARM = {
  lensHot: '#FFFBF2',
  lens: '#F7DDB0',
  beam: '#F3D7A8',
  beamDeep: '#E2BF8C',
  pool: '#FBE6C2',
  poolEdge: '#EBCB9A',
}

function glowDefs(p: string): string {
  return `
<linearGradient id="${p}beam" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="${WARM.beam}" stop-opacity=".78"/>
  <stop offset=".5" stop-color="${WARM.beamDeep}" stop-opacity=".3"/>
  <stop offset="1" stop-color="${WARM.beamDeep}" stop-opacity=".04"/>
</linearGradient>
<linearGradient id="${p}beamEdge" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#fff" stop-opacity="0"/>
  <stop offset=".32" stop-color="#fff"/>
  <stop offset=".68" stop-color="#fff"/>
  <stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<mask id="${p}beamMask" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
  <rect x="2" y="0" width="28" height="32" fill="url(#${p}beamEdge)"/>
</mask>
<radialGradient id="${p}pool" cx=".5" cy=".5" r=".5">
  <stop offset="0" stop-color="${WARM.pool}"/>
  <stop offset=".5" stop-color="${WARM.poolEdge}" stop-opacity=".5"/>
  <stop offset="1" stop-color="${WARM.poolEdge}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="${p}lens" cx=".5" cy=".38" r=".62">
  <stop offset="0" stop-color="${WARM.lensHot}"/>
  <stop offset="1" stop-color="${WARM.lens}"/>
</radialGradient>
<linearGradient id="${p}rim" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#ECE8E2"/>
  <stop offset="1" stop-color="#6B6763"/>
</linearGradient>
<filter id="${p}soft" x="-30%" y="-30%" width="160%" height="160%">
  <feGaussianBlur stdDeviation=".7"/>
</filter>
<filter id="${p}halo" x="-60%" y="-300%" width="220%" height="700%">
  <feGaussianBlur stdDeviation="1.5"/>
</filter>`
}

/** The light itself, on the 32-unit grid. */
function glowBody(p: string): string {
  return `
<g class="lk-aim-pool"><g class="lk-pool"><ellipse cx="16" cy="25.6" rx="13" ry="2.4" fill="url(#${p}pool)" filter="url(#${p}soft)"/></g></g>
<g class="lk-aim-beam"><g class="lk-beam" mask="url(#${p}beamMask)"><path d="M11 8.3H21L27.6 25.6H4.4Z" fill="url(#${p}beam)" filter="url(#${p}soft)"/></g></g>
<g class="lk-aim-lens"><g class="lk-halo"><ellipse cx="16" cy="8.9" rx="6.2" ry="2.2" fill="${WARM.beam}" opacity=".55" filter="url(#${p}halo)"/></g></g>
<ellipse cx="16" cy="8" rx="6.2" ry="2.05" fill="url(#${p}rim)"/>
<ellipse cx="16" cy="8.15" rx="5.2" ry="1.5" fill="#2B2926"/>
<g class="lk-aim-lens"><g class="lk-lit"><ellipse cx="16" cy="8.15" rx="5.2" ry="1.5" fill="url(#${p}lens)"/></g></g>`
}

function headerBody(p: string): string {
  const { cx, top, floor } = BEAM
  return `
<g class="lk-aim-pool"><g class="lk-pool"><ellipse cx="${cx}" cy="${floor}" rx="12" ry="3.4" fill="url(#${p}pool)" filter="url(#${p}soft)" opacity=".26"/></g></g>
<g class="lk-aim-beam"><g class="lk-beam" mask="url(#${p}beamMask)"><path d="M12.4 ${top}H19.6L26.5 ${floor}H5.5Z" fill="url(#${p}beam)" filter="url(#${p}soft)" opacity=".58"/></g></g>
<g class="lk-aim-lens"><g class="lk-halo"><ellipse cx="${cx}" cy="9.2" rx="4.8" ry="1.6" fill="${WARM.beam}" filter="url(#${p}halo)" opacity=".28"/></g></g>
<path d="M16 1.5V5.4" stroke="#716B61" stroke-width=".8" stroke-linecap="round"/>
<path d="M14.4 4.9H17.6Q18.6 4.9 19.1 5.8L20.8 8.5H11.2L12.9 5.8Q13.4 4.9 14.4 4.9Z" fill="#393631" stroke="#777065" stroke-width=".45" stroke-linejoin="round"/>
<g class="lk-aim-lens"><g class="lk-lit"><rect x="12.4" y="7.8" width="7.2" height="1.1" rx=".55" fill="url(#${p}lens)"/></g></g>`
}

function attrs(viewBox: string, size?: number): string {
  const dims = size ? ` width="${size}" height="${size}"` : ''
  return `xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${dims} fill="none" role="img" aria-label="Lowkey"`
}

export function markSvg(variant: MarkVariant, opts: MarkOptions = {}): string {
  const p = opts.id ? `${opts.id}-` : 'lk-'

  if (variant === 'small') {
    return `<svg ${attrs('0 0 16 16', opts.size)}>
<defs><linearGradient id="${p}sbeam" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="${WARM.beam}" stop-opacity=".62"/>
  <stop offset="1" stop-color="${WARM.beamDeep}" stop-opacity=".06"/>
</linearGradient></defs>
<rect width="16" height="16" rx="3.5" fill="#121212"/>
<path d="M5.4 4.9H10.6L13.2 12.6H2.8Z" fill="url(#${p}sbeam)"/>
<ellipse cx="8" cy="12.6" rx="6" ry="1.25" fill="${WARM.pool}" opacity=".82"/>
<ellipse cx="8" cy="4.4" rx="3.9" ry="1.55" fill="#8A8580"/>
<ellipse cx="8" cy="4.5" rx="3.15" ry="1.05" fill="${WARM.lensHot}"/>
</svg>`
  }

  if (variant === 'tile') {
    const r = opts.bleed ? 0 : 7.5
    const inset = opts.bleed ? 0 : 1
    const w = 32 - inset * 2
    return `<svg ${attrs('0 0 32 32', opts.size)}>
<defs>${glowDefs(p)}
<linearGradient id="${p}tile" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#1C1C1E"/><stop offset="1" stop-color="#0B0B0C"/>
</linearGradient>
<linearGradient id="${p}tileEdge" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#fff" stop-opacity=".22"/>
  <stop offset=".35" stop-color="#fff" stop-opacity=".04"/>
  <stop offset="1" stop-color="#fff" stop-opacity=".08"/>
</linearGradient>
</defs>
<rect x="${inset}" y="${inset}" width="${w}" height="${w}" rx="${r}" fill="url(#${p}tile)"/>
${opts.bleed ? '' : `<rect x="1.15" y="1.15" width="29.7" height="29.7" rx="7.35" stroke="url(#${p}tileEdge)" stroke-width=".3"/>`}
<g transform="translate(16 16) scale(.8) translate(-16 -16.6)">${glowBody(p)}</g>
</svg>`
  }

  return `<svg ${attrs('0 0 32 32', opts.size)}>
<defs>${glowDefs(p)}</defs>
${variant === 'header' ? headerBody(p) : glowBody(p)}
</svg>`
}

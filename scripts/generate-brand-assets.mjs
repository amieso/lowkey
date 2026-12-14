// Regenerates every static brand asset from src/lib/brand-mark.ts.
//
//   npm run brand
//
// Writes the favicon (SVG + 32px PNG), the 180px apple icon, the email logos
// and the OG card and X avatar. Headless Chrome renders both wordmarks.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { markSvg } from '../src/lib/brand-mark.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = (p) => join(root, p)

async function raster(svg, size, file) {
  // Render at high density, then downsample, so thin rims stay crisp.
  await sharp(Buffer.from(svg), { density: 72 * Math.max(4, (size * 2) / 16) })
    .resize(size, size)
    .png()
    .toFile(out(file))
  console.log(`  ${file} (${size}px)`)
}

console.log('Brand assets:')
writeFileSync(out('src/app/icon.svg'), markSvg('small') + '\n')
console.log('  src/app/icon.svg')
await raster(markSvg('small'), 32, 'src/app/icon.png')
await raster(markSvg('tile', { bleed: true }), 180, 'src/app/apple-icon.png')
await raster(markSvg('tile'), 164, 'public/logo-black.png')
await raster(markSvg('tile'), 164, 'public/logo-email.png')

// OG card: the yellow header wordmark, nothing else. Link previews add their own title.
// After changing it, bump the ?v= on OG_IMAGE in src/app/layout.tsx.
const chrome = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync)
if (!chrome) {
  console.warn('  public/og.png and public/x-avatar.png skipped: no Chrome/Chromium found')
} else {
  const dir = mkdtempSync(join(tmpdir(), 'lowkey-og-'))
  const html = `<!doctype html><html><head>
<style>
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0a0a0a}
  .stage{width:1200px;height:630px;display:flex;align-items:center;justify-content:center;background:#0a0a0a}
  .wordmark{font-family:-apple-system,BlinkMacSystemFont,"SF Pro",system-ui,sans-serif;font-weight:700;
    font-size:168px;line-height:1;letter-spacing:-0.025em;color:#FEFD03;transform:translateY(-6px)}
</style></head><body><div class="stage">
  <span class="wordmark">lowkey</span>
</div></body></html>`
  function screenshot(name, width, height, css = '') {
    writeFileSync(join(dir, 'index.html'), html.replace('</style>', css + '</style>'))
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=${width},${height}`, '--virtual-time-budget=8000',
      `--screenshot=${out(`public/${name}.png`)}`, `file://${join(dir, 'index.html')}`,
    ], { stdio: 'ignore' })
    console.log(`  public/${name}.png (${width}x${height})`)
  }
  screenshot('og', 1200, 630)
  screenshot('x-avatar', 1024, 1024, `
    html,body,.stage{width:1024px;height:1024px}
    .wordmark{font-size:268px;transform:translateY(-9px)}
  `)
  rmSync(dir, { recursive: true, force: true })
}

// Regenerates every static brand asset from src/lib/brand-mark.ts.
//
//   npm run brand
//
// Writes the favicon (SVG + 32px PNG), the 180px apple icon, the email logos
// and the 1200x630 OG card. The OG card is screenshotted with headless Chrome
// so the Kanit wordmark renders with the real font (sharp/librsvg only sees
// system fonts).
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

// OG card: the light falls on the wordmark.
const chrome = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync)
if (!chrome) {
  console.warn('  public/og.png skipped: no Chrome/Chromium found')
} else {
  const dir = mkdtempSync(join(tmpdir(), 'lowkey-og-'))
  const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Kanit:wght@700&family=Inter:wght@400&display=block" rel="stylesheet">
<style>
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0a0a0a}
  .stage{position:relative;width:1200px;height:630px;
    background:radial-gradient(ellipse 60% 55% at 50% 62%, rgba(243,215,168,.07), transparent 70%), #0a0a0a}
  .light{position:absolute;left:50%;top:-6px;transform:translateX(-50%);width:520px;height:520px}
  .word{position:absolute;left:0;right:0;top:330px;text-align:center;
    font:700 112px/1 Kanit,sans-serif;letter-spacing:-.02em;color:#F6EBDD;
    text-shadow:0 0 40px rgba(243,215,168,.25)}
  .tag{position:absolute;left:0;right:0;top:486px;text-align:center;
    font:400 26px/1.3 Inter,sans-serif;color:rgba(246,235,221,.5)}
</style></head><body><div class="stage">
  <div class="light">${markSvg('glow', { id: 'og' })}</div>
  <div class="word">lowkey</div>
  <div class="tag">The best product launch videos</div>
</div></body></html>`
  writeFileSync(join(dir, 'og.html'), html)
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1200,630', '--virtual-time-budget=8000',
    `--screenshot=${out('public/og.png')}`, `file://${join(dir, 'og.html')}`,
  ], { stdio: 'ignore' })
  rmSync(dir, { recursive: true, force: true })
  console.log('  public/og.png (1200x630)')
}

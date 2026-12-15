#!/usr/bin/env node
// Hook library extraction: the first 10 seconds of each video as one
// timestamped contact sheet at 4fps, for the model pass that times the
// product reveal and names the hook (src/data/hooks.json).
//
//   npm run hooks -- missing      # videos not yet in hooks.json
//   npm run hooks -- all | <id> <id> ...
//
// Pulls a Mux instant clip (?asset_end_time=10), so only ~10s is downloaded.
// Output: uploads/hooks/<id>/{sheet_000.jpg, opening.txt}. The model pass reads
// both and writes uploads/hooks/<id>/hook.json; `npm run hooks -- --merge`
// folds those into src/data/hooks.json. The labelling brief: scripts/hooks-brief.md.
import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const OUT = path.join(ROOT, 'uploads', 'hooks')
const HOOKS_JSON = path.join(ROOT, 'src', 'data', 'hooks.json')
const run = promisify(execFile)
const FPS = 4
const SECONDS = 10

function parseVideos() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'data', 'videos.ts'), 'utf8')
  const matches = [...src.matchAll(/\bid: '(\d+)'/g)]
  return matches.map((m, i) => {
    const slice = src.slice(m.index, matches[i + 1]?.index ?? src.length)
    const pick = (re) => slice.match(re)?.[1] ?? null
    return {
      id: m[1],
      title: pick(/\btitle: '([^']*)'/),
      company: pick(/\bcompany: '([^']*)'/),
      videoUrl: pick(/videoUrl: '([^']*)'/),
      aspectRatio: pick(/aspectRatio: '([^']*)'/),
    }
  })
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function merge() {
  const hooks = readJson(HOOKS_JSON, {})
  let n = 0
  for (const id of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) {
    const hook = readJson(path.join(OUT, id, 'hook.json'), null)
    if (!hook) continue
    hooks[id] = hook
    n++
  }
  const sorted = Object.fromEntries(Object.entries(hooks).sort(([a], [b]) => Number(a) - Number(b)))
  fs.writeFileSync(HOOKS_JSON, JSON.stringify(sorted, null, 2) + '\n')
  console.log(`merged ${n} → ${path.relative(ROOT, HOOKS_JSON)} (${Object.keys(sorted).length} total)`)
}

// The opening as text: transcript and on-screen text from the enrichment pass.
function openingText(id) {
  const t = readJson(path.join(ROOT, 'src', 'data', 'transcripts.json'), {})[id]
  const e = readJson(path.join(ROOT, 'src', 'data', 'enrichment.json'), {})[id]
  const speech = (t?.segments ?? []).filter((s) => s.start < SECONDS)
    .map((s) => `[${s.start.toFixed(1)}–${s.end.toFixed(1)}] ${s.text.trim()}`)
  const screen = (e?.onScreenText ?? []).filter((s) => s.time < SECONDS)
    .map((s) => `[${s.time}s] ${s.text}`)
  return [
    `Speech (first ${SECONDS}s):`, ...(speech.length ? speech : ['(none)']), '',
    `On-screen text (first ${SECONDS}s, from a 2fps pass):`, ...(screen.length ? screen : ['(none)']), '',
    `Visual summary of the whole video: ${e?.visualSummary ?? '(none)'}`,
  ].join('\n')
}

async function extract(v) {
  const dir = path.join(OUT, v.id)
  if (fs.existsSync(path.join(dir, 'sheet_000.jpg'))) return
  const frames = path.join(dir, 'frames')
  fs.mkdirSync(frames, { recursive: true })
  const clip = `${v.videoUrl}?asset_end_time=${SECONDS}`
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', clip, '-t', String(SECONDS),
    '-vf', `fps=${FPS},scale=320:-2`, '-q:v', '3', path.join(frames, 'f_%05d.jpg')])
  const portrait = v.aspectRatio === '9:16' || v.aspectRatio === '4:5'
  const [cols, rows, cellW] = portrait ? ['10', '4', '180'] : ['8', '5', '300']
  await run('python3', [path.join(__dirname, '_montage.py'), frames, dir, String(FPS), cols, rows, cellW, 'precise'])
  fs.renameSync(path.join(dir, 'montage_000.jpg'), path.join(dir, 'sheet_000.jpg'))
  fs.rmSync(frames, { recursive: true, force: true })
  fs.writeFileSync(path.join(dir, 'opening.txt'), `${v.company} — ${v.title} (aspect ${v.aspectRatio})\n\n${openingText(v.id)}\n`)
}

const args = process.argv.slice(2)
if (args.includes('--merge')) {
  merge()
} else {
  const all = parseVideos().filter((v) => v.videoUrl)
  const done = readJson(HOOKS_JSON, {})
  const pick = args[0] === 'all' ? all
    : args[0] === 'missing' || !args.length ? all.filter((v) => !done[v.id])
    : all.filter((v) => args.includes(v.id))
  let i = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < pick.length) {
      const v = pick[i++]
      try { await extract(v); console.log(`✓ ${v.id} ${v.company} — ${v.title}`) }
      catch (err) { console.log(`✗ ${v.id}: ${err.message.split('\n')[0]}`) }
    }
  }))
}

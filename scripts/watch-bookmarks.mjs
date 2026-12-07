// Watch an X bookmark folder for new video tweets.
//
//   node scripts/watch-bookmarks.mjs auth            one-time OAuth 2.0 (PKCE) login in the browser
//   node scripts/watch-bookmarks.mjs folders         list your bookmark folders (id + name)
//   node scripts/watch-bookmarks.mjs check           print new video tweet URLs, one per line
//   node scripts/watch-bookmarks.mjs mark <id|url>…  record tweets as handled (added or rejected)
//   node scripts/watch-bookmarks.mjs baseline        mark everything currently in the folder as handled
//
// Bookmarks need user-context auth, so the app-only X_BEARER_TOKEN can't read them.
// Env: X_CLIENT_ID (+ X_CLIENT_SECRET for a confidential client), X_BOOKMARK_FOLDER (folder name or id).
// The X app's OAuth 2.0 callback must include http://127.0.0.1:8787/callback.
//
// "check" never re-reports a tweet that is in scripts/.bookmarks-state.json or already a
// video's sourceUrl in videos.ts, so a failed add is retried on the next run until it's marked.
import fs from 'fs'
import path from 'path'
import http from 'http'
import crypto from 'crypto'
import { execFile } from 'child_process'
import dotenv from 'dotenv'

dotenv.config({ quiet: true })
dotenv.config({ path: path.join(process.cwd(), '.env.local'), quiet: true })

const API = 'https://api.x.com/2'
const REDIRECT_URI = 'http://127.0.0.1:8787/callback'
const SCOPES = 'tweet.read users.read bookmark.read offline.access'
const TOKEN_FILE = path.join(process.cwd(), 'scripts/.x-oauth.json')
const STATE_FILE = path.join(process.cwd(), 'scripts/.bookmarks-state.json')
const VIDEOS_FILE = path.join(process.cwd(), 'src/data/videos.ts')

const CLIENT_ID = process.env.X_CLIENT_ID
const CLIENT_SECRET = process.env.X_CLIENT_SECRET

function die(msg) {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
}

// ---------- OAuth ----------

async function tokenRequest(params) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' }
  if (CLIENT_SECRET) {
    headers.Authorization = 'Basic ' + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')
  } else {
    params.client_id = CLIENT_ID
  }
  const res = await fetch(`${API}/oauth2/token`, { method: 'POST', headers, body: new URLSearchParams(params) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) die(`token request failed (${res.status}): ${JSON.stringify(body)}`)
  return {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: Date.now() + (body.expires_in ?? 7200) * 1000,
  }
}

async function auth() {
  if (!CLIENT_ID) die('X_CLIENT_ID is not set (X developer portal → your app → Keys and tokens → OAuth 2.0 Client ID)')
  const verifier = crypto.randomBytes(32).toString('base64url')
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
  const state = crypto.randomBytes(16).toString('hex')
  const url =
    'https://x.com/i/oauth2/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      scope: SCOPES,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, REDIRECT_URI)
      if (u.pathname !== '/callback') return res.writeHead(404).end()
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code')
      res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/plain' })
      res.end(ok ? 'Lowkey bookmark watcher authorized. You can close this tab.' : 'Authorization failed.')
      server.close()
      ok ? resolve(u.searchParams.get('code')) : reject(new Error(u.searchParams.get('error') || 'state mismatch'))
    })
    server.listen(8787, '127.0.0.1', () => {
      console.log(`Opening the browser. If it doesn't open, visit:\n${url}\n`)
      execFile('open', [url], () => {})
    })
  })

  writeJson(TOKEN_FILE, await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, code_verifier: verifier }))
  console.log(`✓ Saved tokens to ${path.relative(process.cwd(), TOKEN_FILE)}`)
}

// X rotates the refresh token on every refresh, so the new pair must be written back
// before anything else can fail.
async function accessToken() {
  const tok = readJson(TOKEN_FILE, null)
  if (!tok) die(`no tokens — run "node scripts/watch-bookmarks.mjs auth" first`)
  if (tok.expires_at - Date.now() > 60_000) return tok.access_token
  if (!CLIENT_ID) die('X_CLIENT_ID is not set')
  const fresh = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh_token })
  writeJson(TOKEN_FILE, fresh)
  return fresh.access_token
}

async function api(pathname, params = {}) {
  const url = `${API}${pathname}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken()}` } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) die(`GET ${pathname} failed (${res.status}): ${JSON.stringify(body)}`)
  return body
}

// ---------- Bookmarks ----------

async function me() {
  return (await api('/users/me')).data.id
}

async function listFolders(userId) {
  const folders = []
  let token
  do {
    const body = await api(`/users/${userId}/bookmarks/folders`, token ? { pagination_token: token } : {})
    folders.push(...(body.data ?? []))
    token = body.meta?.next_token
  } while (token)
  return folders
}

async function resolveFolder(userId) {
  const want = process.env.X_BOOKMARK_FOLDER
  if (!want) die('X_BOOKMARK_FOLDER is not set (folder name or id — see "folders")')
  const folders = await listFolders(userId)
  const hit = folders.find((f) => f.id === want) ?? folders.find((f) => f.name.toLowerCase() === want.toLowerCase())
  if (!hit) die(`no bookmark folder "${want}". Folders: ${folders.map((f) => f.name).join(', ') || '(none)'}`)
  return hit.id
}

async function folderTweetIds(userId, folderId) {
  const ids = []
  let token
  do {
    const body = await api(`/users/${userId}/bookmarks/folders/${folderId}`, token ? { pagination_token: token } : {})
    ids.push(...(body.data ?? []).map((t) => t.id))
    token = body.meta?.next_token
  } while (token)
  return ids
}

// Returns [{ id, url }] for the tweets that carry a native video.
async function videoTweets(ids) {
  const out = []
  for (let i = 0; i < ids.length; i += 100) {
    const body = await api('/tweets', {
      ids: ids.slice(i, i + 100).join(','),
      expansions: 'attachments.media_keys,author_id',
      'media.fields': 'type',
      'user.fields': 'username',
    })
    const videoKeys = new Set((body.includes?.media ?? []).filter((m) => m.type === 'video').map((m) => m.media_key))
    const users = new Map((body.includes?.users ?? []).map((u) => [u.id, u.username]))
    for (const t of body.data ?? []) {
      if (!(t.attachments?.media_keys ?? []).some((k) => videoKeys.has(k))) continue
      out.push({ id: t.id, url: `https://x.com/${users.get(t.author_id) ?? 'i'}/status/${t.id}` })
    }
  }
  return out
}

function knownTweetIds() {
  const known = new Set(readJson(STATE_FILE, { handled: [] }).handled)
  const src = fs.readFileSync(VIDEOS_FILE, 'utf8')
  for (const m of src.matchAll(/sourceUrl:\s*'https?:\/\/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/g)) known.add(m[1])
  return known
}

function mark(ids) {
  const state = readJson(STATE_FILE, { handled: [] })
  const set = new Set(state.handled)
  for (const raw of ids) set.add(String(raw).match(/(\d{6,})/)?.[1] ?? raw)
  writeJson(STATE_FILE, { handled: [...set] })
}

async function check({ baseline = false } = {}) {
  const userId = await me()
  const folderId = await resolveFolder(userId)
  const known = knownTweetIds()
  const fresh = (await folderTweetIds(userId, folderId)).filter((id) => !known.has(id))
  if (baseline) {
    mark(fresh)
    console.error(`✓ baseline: marked ${fresh.length} existing tweet(s) as handled`)
    return
  }
  if (!fresh.length) return
  const videos = await videoTweets(fresh)
  // Tweets without a video can never become one, so stop re-checking them.
  const videoIds = new Set(videos.map((v) => v.id))
  mark(fresh.filter((id) => !videoIds.has(id)))
  for (const v of videos) console.log(v.url)
}

const [cmd, ...args] = process.argv.slice(2)
switch (cmd) {
  case 'auth':
    await auth()
    break
  case 'folders':
    for (const f of await listFolders(await me())) console.log(`${f.id}\t${f.name}`)
    break
  case 'check':
    await check()
    break
  case 'baseline':
    await check({ baseline: true })
    break
  case 'mark':
    if (!args.length) die('usage: mark <tweet id or url>…')
    mark(args)
    break
  default:
    die('usage: watch-bookmarks.mjs auth | folders | check | baseline | mark <id>…')
}

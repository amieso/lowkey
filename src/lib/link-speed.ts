// Estimates the connection's real throughput from the previews' own downloads,
// across all players. (Each hls.js instance only sees its small share of the
// line, and navigator.connection tops out at 10Mbps.)

const SLOW_BELOW_MBPS = 24
const FAST_ABOVE_MBPS = 32 // hysteresis, so quality doesn't flip-flop
// With fewer parallel downloads the line isn't full and the number means little.
const MIN_PARALLEL = 4
const MIN_SAMPLE_MS = 400
const MIN_SAMPLE_BYTES = 1_500_000

const active = new Set<object>()
let busyMs = 0
let bytes = 0
let busySince = 0
let slow = false

function settle(now: number) {
  if (busySince) busyMs += now - busySince
  busySince = active.size >= MIN_PARALLEL ? now : 0
}

export function downloadStarted(player: object) {
  settle(performance.now())
  active.add(player)
  if (!busySince && active.size >= MIN_PARALLEL) busySince = performance.now()
}

export function downloadEnded(player: object, size = 0) {
  if (!active.has(player)) return
  const wasBusy = busySince > 0
  settle(performance.now())
  active.delete(player)
  if (active.size < MIN_PARALLEL) busySince = 0
  if (!wasBusy) return
  bytes += size
  if (busyMs < MIN_SAMPLE_MS || bytes < MIN_SAMPLE_BYTES) return
  const mbps = (bytes * 8) / busyMs / 1000
  slow = slow ? mbps < FAST_ABOVE_MBPS : mbps < SLOW_BELOW_MBPS
  // Keep half the history: steady, but follows a connection that changes.
  bytes /= 2
  busyMs /= 2
}

export function isSlowLink() {
  return slow
}

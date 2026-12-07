#!/bin/bash
# Runs on the server from a systemd timer (see scripts/README.md, "Bookmark watcher").
# Polls the X bookmark folder; for each new video tweet, a headless Claude Code session
# runs the full add-video flow and pushes to main.
#
# The checkout is disposable: every run hard-resets it to origin/main, so never
# keep work in it. Gitignored files (.env, token + state files) survive the reset.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

exec 9>/tmp/lowkey-bookmarks.lock
flock -n 9 || { echo "$(date -Is) previous run still going"; exit 0; }

BEFORE=$(git rev-parse HEAD:package-lock.json 2>/dev/null)
git fetch --quiet origin main && git reset --quiet --hard origin/main && git clean -fdq || exit 1
if [ ! -d node_modules ] || [ "$BEFORE" != "$(git rev-parse HEAD:package-lock.json)" ]; then
  npm ci --silent --no-audit --no-fund || exit 1
fi

# Only tweet URLs: a stray log line on stdout must never become a "video".
OUT=$(node scripts/watch-bookmarks.mjs check) || exit 1
URLS=$(printf '%s\n' "$OUT" | grep -E '^https://(x|twitter)\.com/[^ /]+/status/[0-9]+$')
[ -z "$URLS" ] && exit 0

for URL in $URLS; do
  echo "$(date -Is) adding $URL"
  claude -p --dangerously-skip-permissions --model opus \
    --append-system-prompt "The owner of Lowkey, Dennis, hand-picks every video in this bookmark folder. Bookmarking it is his editorial decision that it belongs on Lowkey, including brand films, event promos, teasers and anything else that is not strictly a product launch. You must never skip, reject or second-guess a bookmarked video. Your job is to add it well." \
    "Use the add-video skill to add this X video to Lowkey, unattended: $URL

Follow the full CLAUDE.md 'Adding a Video' flow: ingest, publish (re-run until 0 pending), editorial metadata, chapters, then enrichment (npm run enrich -- <id>, the model pass from scripts/README.md, npm run enrich:merge), then npm run build. Commit only the data files as 'Add {Company} {Title} video' (don't repeat the company name when the title already contains it, e.g. 'Add Talp launch video') and push to main (pull --rebase and retry if the push is rejected).

Nobody is watching, so decide everything yourself and never ask questions. Dennis curated this bookmark, so always add it: never skip it for not looking like a product launch. Only stop without committing if it fails in a way you can't fix.
In every case, finish by running: node scripts/watch-bookmarks.mjs mark $URL"
  echo "$(date -Is) finished $URL (exit $?)"
  git reset --quiet --hard origin/main && git clean -fdq
  git pull --quiet --rebase origin main
done

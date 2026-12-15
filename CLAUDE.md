# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Lowkey is a curated video platform for product launch videos ("Mobbin for launch videos"). Built with Next.js 15 App Router, React 19, TypeScript (strict), Tailwind CSS, and Framer Motion. Deployed on Vercel.

## Commands

```bash
npm run dev          # Dev server with Turbopack (localhost:3000)
npm run build        # Production build
npm run start        # Start production server
npm run lint         # ESLint
```

No test framework is configured.

## Adding a Video

End-to-end flow for turning a source URL (x.com / YouTube / local file) into a live, deep-linkable video. The pipeline scripts do the heavy lifting; the manual part is writing good editorial metadata.

**Prerequisites:** `yt-dlp` and `ffprobe` on PATH (`brew install yt-dlp ffmpeg`). Mux creds (`MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`) must be in `.env` or `.env.local` — the scripts load both from the working dir. These are gitignored, so on any non-Vercel machine (e.g. a server checkout) they must be provisioned manually; without them, drafts get created with empty playback URLs. For login-gated x.com videos, set `TWITTER_COOKIES_FILE` to a Netscape-format cookies export.

1. **Ingest** — `npm run ingest "<source-url>"` (accepts multiple URLs or a local `./file.mp4`). Downloads via yt-dlp, probes duration/aspect ratio via ffprobe, uploads to Mux, and inserts a draft `Video` into `src/data/videos.ts` above the `// INGEST_ANCHOR` line with `TODO:` placeholders and empty `videoUrl`/`thumbnailUrl`. Dedupes on `sourceUrl` + file checksum, so re-running is safe. In-flight uploads tracked in `scripts/.ingest-state.json` (gitignored).
2. **Publish** — `npm run publish`. Polls Mux; once an asset is `ready` it fills `videoUrl` (`https://stream.mux.com/{playbackId}.m3u8`) and `thumbnailUrl` (`.../thumbnail.webp?time=5`). Mux encoding is async — **re-run until it reports `0 still pending`**.
3. **Editorial metadata** — replace the `TODO:` placeholders in the new `videos.ts` entry. Get real details via `yt-dlp --skip-download --dump-json "<url>"` and/or `WebFetch` the source/company site. Match nearby entries:
   - **`slug`** — concise, describes the *video* not the company (company is already in the URL). Fix the auto-slug which often repeats the company name: prefer `framer/3-0`, `openai/atlas`, not `framer/framer-introducing-framer`. Must be globally unique as `companySlug/slug` (build-time guard enforces this).
   - **`title`** — clean display title (`Framer 3.0`), strip "Company - Introducing…" boilerplate.
   - **`company`** / **`companySlug`** — display name + stable lowercase URL key.
   - **`companyLogoUrl`** — logo.dev: `https://img.logo.dev/{domain}?token=pk_S2abCJUVRued_UW_go8tKA&format=png&theme=dark` (reuse token from other entries).
   - **`description`** — 1–2 sentence neutral editorial summary in Lowkey's voice (em dashes welcome); avoid raw marketing copy.
   - **`websiteUrl`**, **`twitterUrl`** — optional links.
   - **`credits`** — ≥1 entry. `role` is `'In-house'` (company made it), `'Agency'`, or `'Creator'`. Include `name`, `handle`, `url`, `bio`, `contactUrl`, `imageUrl`, `twitterHandle` — see nearby entries for shape.
   - **`featured`** — leave `false` unless it should hit the homepage hero. **`publishedDate`** — keep ingest-derived (source upload date). **`duration`** / **`aspectRatio`** — already correct from ffprobe; don't touch.
4. **Chapters** — every video gets them. `npm run chapterize -- <id> --no-frames` pulls frames+audio from the Mux `.m3u8`, builds timestamped 4fps montage sheets, and transcribes via Whisper into `uploads/chapterize/<id>/` (needs `ffmpeg` + `whisper` on PATH; video must be published first). Read every `montage_*.jpg` in order plus `transcript.txt`, then write a `Chapter[]` into `src/data/chapters.ts` keyed by video `id`. Each chapter has a **topical** `title` (2–4 words, what happens in THIS video — never "Introduction"/"Solution"/"Outro"), a `beat` (`hook|problem|solution|in-action|proof|cta`), and an integer `startTime` (first is 0, strictly increasing, none ≥ `duration`). Count scales with runtime (~1 per 12–15s, min 3, max 6); no chapter under ~6s except the final CTA. `rm -rf uploads/chapterize/<id>` after. Bulk backfill/re-do: the script takes `all`/`missing`/id-list, segmented via a subagent-per-video workflow.
5. **Hook** — `npm run hooks -- missing` cuts a 4fps contact sheet of the first 10s into `uploads/hooks/<id>/`. Read `sheet_000.jpg` + `opening.txt` and write `hook.json` per `scripts/hooks-brief.md` (hookType, shownAt, namedAt, opening, line), then `npm run hooks -- --merge` into `src/data/hooks.json`. Unlabelled videos stay off `/hooks`.
6. **Verify** — `npm run build` runs `generateStaticParams` for `/[company]/[slug]` plus the slug-uniqueness guard, so a clean build confirms the route renders. Video is live at `/{companySlug}/{slug}`.
7. **Commit** — the source file moves to `uploads/processed/` (gitignored); the committed change is `src/data/videos.ts` + `src/data/chapters.ts` + `src/data/hooks.json`. Commit as `Add {Company} {Title} video` and push to `main`.

## Architecture

### Routing & Pages
- **Next.js App Router** (`src/app/`) — server components by default, `'use client'` for interactive ones
- `/` — home page with hero (newsletter signup), video grid
- `/company/[slug]` — dynamic company profile pages
- `/api/subscribe` — POST endpoint for newsletter signup (Zod validation); goes to the own email platform (`src/lib/email-platform.ts`)
- `/api/unsubscribe` — GET endpoint for list management
- `/components` — design system showcase page
- `/hooks` — hook library: every video's first 5s on one shared clock (`HookClock`, Mux instant clips via `?asset_end_time=5`), with the product-reveal time from `src/data/hooks.json`

### Key Architectural Patterns

**Video Player System** (`src/components/video/modal/`):
- HLS.js streaming with adaptive bitrate, quality selector, speed controls (0.5x–2x)
- `VideoPlayerHandle` ref interface exposes quality/play methods to parent `VideoModal`
- Segmented seek bar with chapter markers (`src/data/chapters.ts`)
- Custom SVG icons in `src/components/ui/player-icons.tsx` (not Lucide)
- iOS fullscreen via `webkitEnterFullscreen` API

**Card-to-Modal Animation**:
- Framer Motion `layoutId` for shared layout morphing between video cards and modal
- `AnimatePresence` with `mode="wait"` for mount/unmount transitions
- Custom easing: `[0.23, 1, 0.32, 1]`

**Intro Animation** (`src/components/intro/`):
- The live homepage intro is `SupercutIntro` (supercut-intro.tsx): a rectangle eases in at 80% of the viewport and supercuts IN PLACE (speed-ramped, halftone overlay) for ~1s, then splits right there, seamlessly (quadrant shards of the current frame), into four quarter pieces that each CONTINUE supercutting their own dealt frame stream while carrying the whole journey down onto the grid's first four cards on a gentle arc, resolving to live previews as they seat (`[data-supercut-target]` index-stamped in video-grid.tsx; pieces land on the `data-supercut-media` 16:9 box inside VideoCard, not the whole cell). Intro-context signals: `introTargetCount` = how many cards the grid holds back; `introLandedCount` = the ENTIRE grid reveals once the last piece seats (targets as one simultaneous fade, lower rows with their stagger); `introHeroReveal` = the hero fades 50%→100% once all pieces have landed, same beat. Scrolling is locked (html overflow) until the intro's 'done' phase. No audio (autoplay policy makes it impossible pre-gesture). When the four cards aren't all on screen (single-column mobile) it lands on card one alone. Design iterations live on the `/supercut` sandbox route (with an effects panel, incl. the dropped CRT power-on).
- The previous eye-blink intro (`IntroAnimation`, intro-animation.tsx) is kept intact — swap the import in home-page-wrapper.tsx to restore it.
- Context-based phase tracking via `IntroContext`: tracing → holding → settling → done. Header logo and grid reveal key off `settling`; the grid's first card reveals instantly (no fly-in) because the landed supercut rectangle covers it.
- `useFirstVisit` hook uses sessionStorage to play intro once per session; add `?intro` to the URL to replay it. `SKIP_COVER_SCRIPT` makes the same decision inline in the server HTML so returning visitors never see the black cover; keep the two in step
- Children mount at `contentReady` to allow header logo animation; the intro start is gated on `mediaReady` (above-fold previews painted) with a 2.5s cap

**Brand mark** (`src/lib/brand-mark.ts`):
- The logo is a "lowkey light" (recessed downlight, warm beam, floor pool), defined once as SVG strings in three variants: `glow` (header, OG), `tile` (apple icon, email), `small` (favicon)
- `LowkeyLight` (`src/components/ui/lowkey-light.tsx`) renders it in the header; `on` flips at intro completion and plays a CSS switch-on flicker, then holds steady (no infinite CSS loop on the SVG: it can't be composited and forced a main-thread frame every refresh)
- `npm run brand` regenerates `src/app/icon.{svg,png}`, `apple-icon.png`, `public/logo-{black,email}.png` and `public/og.png` (headless Chrome for the Kanit wordmark). Re-run after changing the mark

**Data Layer**:
- Static mock data in `src/data/videos.ts` and `src/data/chapters.ts` (no database)
- `src/data/placeholders.json` (generated by `scripts/sync-placeholders.mjs` in `prebuild`, committed): per-thumbnail blur placeholder plus a `washed` flag for thumbnails Mux renders too flat, which the grid card corrects with a CSS filter. Grid previews start at the thumbnail's `time=` so the still hands over to the same frame; keep that time on a 5s segment boundary
- Type definitions in `src/types/video.ts` with enums for VideoStyle, ProductType, Industry, etc.

**Email/Newsletter** (`src/emails/welcome.tsx`):
- Own email platform (`~/dev/email-platform`, Lowkey workspace) via `src/lib/email-platform.ts`: subscribers + transactional welcome email rendered from React Email, sent through Amazon SES from `hello@mail.lowkey.so`
- React Email components for templates
- Logo served as direct URL from `${NEXT_PUBLIC_SITE_URL}/logo-black.png`

### Path Alias
`@/*` maps to `./src/*`

### Styling
- Tailwind CSS with CSS custom properties for theming (dark theme, RGB values for opacity support)
- Three fonts: Inter (body), Kanit (headings), JetBrains Mono (code) — loaded in `src/app/layout.tsx`
- `cn()` utility in `src/lib/utils.ts` combines clsx + tailwind-merge

### Environment Variables
```
EMAIL_PLATFORM_URL      # own email platform base URL (Railway)
EMAIL_PLATFORM_API_KEY  # Lowkey workspace API key (ek_...)
NEXT_PUBLIC_SITE_URL
```

### Security Headers (next.config.ts)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` (excludes image paths)
- `Referrer-Policy: strict-origin-when-cross-origin`
- Restricted `images.remotePatterns` for img.logo.dev, image.mux.com, stream.mux.com, unavatar.io

You label the opening seconds of product launch videos for a "hook library" on lowkey.so. Designers use it to compare how fast each video reveals its product.

For each video id in your batch, the folder /Users/dennismueller/dev/lowkey/uploads/hooks/<id>/ holds:
- sheet_000.jpg: frames from 0 to 10s at 4fps; each cell's yellow label is its exact time in seconds.
- opening.txt: company, title, the transcript and on-screen text of the first 10s, and a summary of the whole video.

Read BOTH files for every video (view the image; do not guess from the text). Then write /Users/dennismueller/dev/lowkey/uploads/hooks/<id>/hook.json with exactly this shape:

{
  "hookType": "product-first" | "bold-claim" | "story" | "problem" | "title-card" | "tease" | "montage",
  "shownAt": number | null,
  "namedAt": number | null,
  "opening": string,
  "line": string | null
}

Field rules:
- hookType: the dominant device in the FIRST 5 SECONDS only.
  - product-first: opens on the product itself (UI, device, generated output) within ~1s.
  - bold-claim: opens on a stat, announcement, promise or provocation, spoken or as text (e.g. "We raised $200M").
  - story: opens on a scripted scene with characters, before the product.
  - problem: opens by stating or showing a pain point.
  - title-card: opens on a logo, product name or title card.
  - tease: abstract, macro or mysterious visuals that hold back what the product is.
  - montage: a fast cut through many different shots or use cases.
- shownAt: the time label of the FIRST frame where the product itself is clearly visible: its interface, the physical device, or its generated output. A logo, a wordmark, an app icon, a person talking, or a render of the brand alone does NOT count. Use the exact frame label (multiples of 0.25). null if not visible by 9.75s.
- namedAt: the first time the product or company name is shown on screen (logo or wordmark counts) or spoken. Use the frame label for visuals, the transcript start for speech (round down to 0.25). null if not named by 10s.
- opening: one sentence, max 18 words, present tense, plain words: what the viewer sees and hears in the first 5 seconds. No hype adjectives. Example: "Founder on a couch announces a $200M raise as the numbers animate in."
- line: the first words a viewer reads or hears in the first 5s, verbatim and max 12 words (cut with "…"). Prefer speech; use on-screen text if there is no speech. Fix obvious transcription errors only when the frames show the correct text (the transcript says "$200 billion" but the screen says "$200M": use "$200M"). null if neither.

Be precise and consistent; a person reading the library will check shownAt against the video. Write valid JSON only. When all files are written, reply with one line per id: "<id> <hookType> shown=<shownAt> named=<namedAt>". Do not edit any other file.

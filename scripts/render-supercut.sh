#!/usr/bin/env bash
# Run from anywhere with FFmpeg installed. Outputs stay in the ignored media directory.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p launch-video/out
output=launch-video/out/lowkey-supercut-most-viewed.mp4

# Most viewed by X impressions on 2026-12-15, in reading order.
# Use a single rendition per stream so FFmpeg doesn't fetch every HLS variant.
rendition() {
  curl -fsSL "https://stream.mux.com/$1.m3u8" |
    awk '/^https:/ && !found { print; found=1 }'
}

astra=$(rendition ySA6rOA7Dyx2PSR8zgQZlMRRdQDkEGKMvtNDfOXnLVE)
grok=$(rendition izbHnRqJElolLJsq8pQSFSRsOb2OKr9ZhDXtZj9fUrI)
fable=$(rendition RiVAxF01oKJQREGSPEU9cydTz02xLcSgvmC0128Gavn0001w)
cowork=$(rendition llZ0001e02rEFHRrP601W7msUnuqhJzjSOZ02G495y3SfWUo)

# Fill the sides of Fable's square artwork with a blurred copy.
ffmpeg -hide_banner -loglevel error -y \
  -ss 33 -i "$astra" -i "$grok" -ss 9 -i "$fable" -ss 2.6 -i "$cowork" \
  -i public/logo-black.png -filter_complex "
  [0:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[a];
  [1:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[b];
  [2:v]setpts=PTS-STARTPTS,fps=30,scale=538:538,setsar=1,split[art][copy];
  [copy]scale=958:958,crop=958:538,setsar=1,gblur=sigma=36[back];
  [back][art]overlay=(W-w)/2:0[c];
  [3:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[d];
  [a][b][c][d]xstack=inputs=4:layout=0_0|962_0|0_542|962_542:fill=black[grid];
  [4:v]scale=112:112[logo];
  [grid][logo]overlay=(W-w)/2:(H-h)/2" \
  -an -frames:v 300 -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart "$output"
ffprobe -v error -show_entries stream=width,height,duration,nb_frames "$output"

#!/usr/bin/env bash
# Run from anywhere with FFmpeg installed. Outputs stay in the ignored media directory.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p launch-video/out
output=launch-video/out/lowkey-supercut.mp4

# In reading order: Dia, Cofounder 3, Reve, Stealth Startup.
# Use a single rendition per stream so FFmpeg doesn't fetch every HLS variant.
rendition() {
  curl -fsSL "https://stream.mux.com/$1.m3u8" |
    awk '/^https:/ && !found { print; found=1 }'
}

dia=$(rendition eBCy8dOl1gSHKswNMt25Ss5TJghHu6sOYo9MStFehTs)
cofounder=$(rendition HD100JArPmbW886rEuchuZSHPEmUzgiiJDEMQd15ggNU)
reve=$(rendition IB5No4ee8b640002uxWbDjfQZ6mJsu00oYcEuVMXIxX55I)
stealth=$(rendition n4nZhl007gdWvWoP8J3tIM15kjK00WHlFoLYH02vK3hOJI)

# Slightly slow Dia to end before the blackout. Track the portrait framing
# across the title, wide shot and close-ups. Skip Stealth's text overlay and crop its letterbox.
ffmpeg -hide_banner -loglevel error -y \
  -i "$dia" -ss 37.7 -i "$cofounder" -ss 33.25 -i "$reve" -ss 36.5 -i "$stealth" \
  -i public/logo-black.png -filter_complex "
  [0:v]setpts=(PTS-STARTPTS)/0.96,fps=30,scale=958:-2,crop=958:538:0:'if(between(t,2.7,5.8),270,320)',setsar=1[a];
  [1:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[b];
  [2:v]setpts=PTS-STARTPTS,fps=30,scale=958:-2,crop=958:538,setsar=1[c];
  [3:v]setpts=PTS-STARTPTS,fps=30,select='lt(n,178)+gte(n,233)',setpts=N/(30*TB),scale=-2:710,crop=958:538,setsar=1[d];
  [a][b][c][d]xstack=inputs=4:layout=0_0|962_0|0_542|962_542:fill=black[grid];
  [4:v]scale=112:112[logo];
  [grid][logo]overlay=(W-w)/2:(H-h)/2" \
  -an -frames:v 300 -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart "$output"
ffprobe -v error -show_entries stream=width,height,duration,nb_frames "$output"

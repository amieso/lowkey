#!/usr/bin/env bash
# Run from anywhere with FFmpeg installed. Outputs stay in the ignored media directory.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p launch-video/out
output=launch-video/out/lowkey-supercut-motion.mp4

# In reading order: Dia, Framer 3.0, Wonder, Cofounder 3.
# Use a single rendition per stream so FFmpeg doesn't fetch every HLS variant.
rendition() {
  curl -fsSL "https://stream.mux.com/$1.m3u8" |
    awk '/^https:/ && !found { print; found=1 }'
}

dia=$(rendition eBCy8dOl1gSHKswNMt25Ss5TJghHu6sOYo9MStFehTs)
framer=$(rendition urEM4ajbn3t27ZuitaQREqQqDFpIlZfqHuii1UHv20200)
wonder=$(rendition n6ibS6pDOvXbpZCwxW1J3KRBvn7MKI7QDAiVUIKz2u8)
cofounder=$(rendition HD100JArPmbW886rEuchuZSHPEmUzgiiJDEMQd15ggNU)

# Slightly slow Dia to end before the blackout. Track the portrait framing
# across the title, wide shot and close-ups.
ffmpeg -hide_banner -loglevel error -y \
  -i "$dia" -ss 0.4 -i "$framer" -ss 0.3 -i "$wonder" -ss 37.7 -i "$cofounder" \
  -i public/logo-black.png -filter_complex "
  [0:v]setpts=(PTS-STARTPTS)/0.96,fps=30,scale=958:-2,crop=958:538:0:'if(between(t,2.7,5.8),270,320)',setsar=1[a];
  [1:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[b];
  [2:v]setpts=PTS-STARTPTS,fps=30,scale=958:-2,crop=958:538,setsar=1[c];
  [3:v]setpts=PTS-STARTPTS,fps=30,scale=958:538,setsar=1[d];
  [a][b][c][d]xstack=inputs=4:layout=0_0|962_0|0_542|962_542:fill=black[grid];
  [4:v]scale=112:112[logo];
  [grid][logo]overlay=(W-w)/2:(H-h)/2" \
  -an -frames:v 300 -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart "$output"
ffprobe -v error -show_entries stream=width,height,duration,nb_frames "$output"

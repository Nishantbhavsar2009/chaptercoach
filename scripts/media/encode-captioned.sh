#!/bin/bash
set -e
R="$1"; F=/opt/homebrew/bin/ffmpeg
args=()
while IFS= read -r f || [ -n "$f" ]; do args+=(-loop 1 -i "$f"); done < inputs.txt
$F -hide_banner -loglevel error -y -i base.mp4 "${args[@]}" -/filter_complex filter.txt -map "[v21]" -t 176 -c:v libx264 -pix_fmt yuv420p -crf 22 -preset medium -r 30 -movflags +faststart "$R/media/video/draft-demo-captioned.mp4"
$F -hide_banner -loglevel error -y -ss 90 -i "$R/media/video/draft-demo-captioned.mp4" -frames:v 1 capcheck.png

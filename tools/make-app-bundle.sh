#!/bin/bash
# 앱스토어용 묶음: sky-hopper가 실제로 쓰는 파일만 build/app-www 에 복사합니다.
# 사용: bash tools/make-app-bundle.sh   (저장소 맨 위 폴더에서)
set -e
OUT=build/app-www; rm -rf "$OUT"; mkdir -p "$OUT"
cp arcade/sky-hopper.html arcade/sky-hopper.js arcade/arcade.css "$OUT"/ 2>/dev/null || true
while read -r f; do [ -n "$f" ] && mkdir -p "$OUT/$(dirname "$f")" && cp "arcade/$f" "$OUT/$f"; done < tools/sky-hopper-used-assets.txt
cp arcade/audio/CREDITS.txt "$OUT/audio/" 2>/dev/null || true
echo "완료: $(find "$OUT" -type f | wc -l)개 파일, $(du -sh "$OUT" | cut -f1)"

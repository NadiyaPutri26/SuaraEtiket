#!/usr/bin/env bash
set -euo pipefail

OUT_ROOT="public/audio"
LANGS=("id" "jv" "su" "mad")
CODES=("A1" "A2" "A3" "A4")

HAS_FFPROBE=0
command -v ffprobe >/dev/null 2>&1 && HAS_FFPROBE=1

ok=0
fail=0
extra=0

echo "=== Audit Kelengkapan 16 Audio Statis SuaraEtiket ==="
for lang in "${LANGS[@]}"; do
  dir="${OUT_ROOT}/${lang}"
  for code in "${CODES[@]}"; do
    f="${dir}/${code}.mp3"
    if [[ ! -f "${f}" ]]; then
      echo "[HILANG] ${f}"
      fail=$((fail + 1))
      continue
    fi

    size=$(wc -c < "${f}" | tr -d ' ')
    if [[ "${size}" -le 0 ]]; then
      echo "[KOSONG] ${f} (0 byte)"
      fail=$((fail + 1))
      continue
    fi

    if [[ "${HAS_FFPROBE}" -eq 1 ]]; then
      codec=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of default=noprint_wrappers=1:nokey=1 "${f}")
      channels=$(ffprobe -v error -select_streams a:0 -show_entries stream=channels -of default=noprint_wrappers=1:nokey=1 "${f}")
      rate=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of default=noprint_wrappers=1:nokey=1 "${f}")
      bitrate=$(ffprobe -v error -select_streams a:0 -show_entries stream=bit_rate -of default=noprint_wrappers=1:nokey=1 "${f}")
      dur=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${f}" | awk '{printf "%.2f", $1}')

      status="OK"
      if [[ "${codec}" != "mp3" || "${channels}" != "1" || "${rate}" != "22050" ]]; then
        status="SPESIFIKASI"
        fail=$((fail + 1))
      else
        ok=$((ok + 1))
      fi
      printf "[%-11s] %s (%s B, %ss) [codec=%s ch=%s hz=%s bps=%s]\n" "${status}" "${f}" "${size}" "${dur}" "${codec}" "${channels}" "${rate}" "${bitrate}"
    else
      echo "[OK]         ${f} (${size} B)"
      ok=$((ok + 1))
    fi
  done

  if [[ -d "${dir}" ]]; then
    while IFS= read -r item; do
      base=$(basename "${item}")
      if [[ "${base}" != ".gitkeep" && ! "${base}" =~ ^A[1-4]\.mp3$ ]]; then
        echo "[CEK]        File di luar target 16 aturan pakai: ${item}"
        extra=$((extra + 1))
      fi
    done < <(find "${dir}" -maxdepth 1 -type f | sort)
  fi
done

echo ""
echo "Ringkasan: ${ok}/16 OK | ${fail} bermasalah | ${extra} file luar target."
[[ "${fail}" -eq 0 ]] || exit 1

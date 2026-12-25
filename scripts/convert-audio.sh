#!/usr/bin/env bash
set -euo pipefail

SRC_ROOT="${1:-audio_src}"
OUT_ROOT="public/audio"
LANGS=("id" "jv" "su" "mad")
CODES=("A1" "A2" "A3" "A4")
TEMPO_FILTER=""

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ERROR: ffmpeg belum terpasang." >&2
  exit 1
fi

converted=0
missing=0

for lang in "${LANGS[@]}"; do
  mkdir -p "${OUT_ROOT}/${lang}"
  for code in "${CODES[@]}"; do
    src_file=""
    for ext in wav flac m4a ogg mp3; do
      candidate="${SRC_ROOT}/${lang}/${code}.${ext}"
      if [[ -f "${candidate}" && -s "${candidate}" ]]; then
        src_file="${candidate}"
        break
      fi
    done

    if [[ -z "${src_file}" ]]; then
      echo "[LEWAT] Sumber tidak ditemukan/kosong: ${SRC_ROOT}/${lang}/${code}.{wav|flac|m4a|ogg|mp3}"
      missing=$((missing + 1))
      continue
    fi

    out_file="${OUT_ROOT}/${lang}/${code}.mp3"
    echo "[KONVERSI] ${src_file} -> ${out_file}"

    ffmpeg -y -hide_banner -loglevel error \
      -i "${src_file}" \
      -vn \
      -af "${TEMPO_FILTER}highpass=f=80,loudnorm=I=-16:TP=-1.5:LRA=11" \
      -ac 1 \
      -ar 22050 \
      -codec:a libmp3lame \
      -b:a 32k \
      -write_xing 0 \
      -map_metadata -1 \
      "${out_file}"

    converted=$((converted + 1))
  done
done

echo ""
echo "Selesai: ${converted}/16 file dikonversi, ${missing} sumber belum tersedia."
[[ "${missing}" -eq 0 ]] || exit 1

#!/usr/bin/env bash
#
# Download the Swiss Ephemeris data files (.se1) required by pyswisseph.
#
# The backend computes sidereal planetary positions with `swe.calc_ut(...,
# FLG_SWIEPH ...)` (see app/astro/ephemeris.py), which requires the compressed
# Swiss Ephemeris files to exist in the directory passed to
# `swe.set_ephe_path()` — `EPHE_PATH`, defaulting to ./ephe.
#
# Files downloaded (asteroid/moon files are not required for the 13 standard
# bodies, but sepl + semo cover planets and Moon for 1800 BC - 2400 AD):
#   - sepl_18.se1 : main planet ephemeris  (REQUIRED)
#   - semo_18.se1 : moon ephemeris         (REQUIRED)
#
# Source: the official Swiss Ephemeris distribution, which astro.com's FTP
# archive now redirects to Alois Treindl's (the author's) public GitHub
# repository: https://github.com/aloistr/swisseph (ephe/ directory).
#
# Usage: ./download_ephe.sh [target-dir]   (default target: ./ephe)

set -euo pipefail

BASE_URL="${EPHE_BASE_URL:-https://raw.githubusercontent.com/aloistr/swisseph/master/ephe}"
TARGET_DIR="${1:-./ephe}"

FILES=(
  "sepl_18.se1"
  "semo_18.se1"
)

mkdir -p "${TARGET_DIR}"

for file in "${FILES[@]}"; do
  dest="${TARGET_DIR}/${file}"
  if [[ -s "${dest}" ]]; then
    echo "[ephe] ${file} already present, skipping"
    continue
  fi
  echo "[ephe] downloading ${file} ..."
  curl --fail --location --show-error --silent \
    "${BASE_URL}/${file}" -o "${dest}"
  echo "[ephe] saved $(wc -c < "${dest}" | tr -d ' ') bytes -> ${dest}"
done

# Fail loudly if the essential main-planet file is missing — pyswisseph
# silently falls back to Moshier (low-precision) when files are absent, which
# would quietly degrade chart accuracy.
if [[ ! -s "${TARGET_DIR}/sepl_18.se1" ]]; then
  echo "ERROR: ${TARGET_DIR}/sepl_18.se1 is missing after download" >&2
  exit 1
fi

echo "[ephe] done: files in ${TARGET_DIR}"

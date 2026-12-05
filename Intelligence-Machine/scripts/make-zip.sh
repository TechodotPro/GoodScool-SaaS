#!/usr/bin/env bash
# Builds a clean source ZIP from git-tracked files only: no node_modules, no dist, no .env, no databases.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-../aptly-intelligence-machine-source.zip}"
rm -f "$OUT"
git ls-files -z | grep -zvE '^(docs/screenshots/mobile-|\.env$|.*\.db$)' | xargs -0 zip -q "$OUT"
# Safety net: refuse to ship anything that looks like a secret.
if unzip -p "$OUT" 2>/dev/null | grep -aEq 'sk-ant-[A-Za-z0-9_-]{20,}|aptly_pat_[0-9a-f]{48}'; then echo "Secret-like string found in ZIP; aborting" >&2; rm -f "$OUT"; exit 1; fi
echo "Wrote $OUT ($(du -h "$OUT" | cut -f1), $(unzip -Z1 "$OUT" | wc -l) files)"

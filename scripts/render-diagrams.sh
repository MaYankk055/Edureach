#!/usr/bin/env bash
# Renders the Mermaid blocks in docs/*.md to SVG/PNG in docs/diagrams/.
# Usage: scripts/render-diagrams.sh
# Override the renderer with MMDC=/path/to/mmdc. Needs Chrome/Chromium; set PUPPETEER_EXECUTABLE_PATH if it isn't found automatically.
set -euo pipefail
MMDC="${MMDC:-pnpm dlx @mermaid-js/mermaid-cli}"
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# extract <file> <block-index> <name>: writes the Nth ```mermaid block of <file> to $tmp/<name>.mmd
extract() {
  awk -v want="$2" '
    /^```mermaid/ { n++; inblock = (n == want); next }
    /^```/ && inblock { inblock = 0; next }
    inblock { print }
  ' "$1" > "$tmp/$3.mmd"
}

extract docs/01-architecture.md 1 system-architecture
extract docs/01-architecture.md 2 chat-tutor-sequence
extract docs/01-architecture.md 3 sync-sequence
extract docs/02-er-diagram.md 1 er-diagram

echo '{"args":["--no-sandbox"]}' > "$tmp/puppeteer.json"
for f in "$tmp"/*.mmd; do
  name="$(basename "$f" .mmd)"
  $MMDC -p "$tmp/puppeteer.json" -b white -i "$f" -o "docs/diagrams/$name.svg"
done
for name in system-architecture er-diagram; do
  $MMDC -p "$tmp/puppeteer.json" -b white -s 2 -i "$tmp/$name.mmd" -o "docs/diagrams/$name.png"
done
echo "Rendered to docs/diagrams/"

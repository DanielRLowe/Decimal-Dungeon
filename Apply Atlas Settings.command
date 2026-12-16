#!/bin/zsh
# Keep this helper with the source project on the parent's Mac.
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! command -v python3 >/dev/null || [[ ! -d node_modules/esbuild ]]; then
  print 'This helper needs the original project, Node, Python 3 and the installed project dependencies.'
  print 'See Build and verify Atlas Command in README.md.'
  exit 1
fi
node scripts/build-atlas.mjs --zip --update-local
print 'Ready. To play on a different Mac, use the new Atlas-Command-Browser.zip.'

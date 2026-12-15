#!/bin/sh
# Joins the source parts into the single app.js the page loads.
set -e
cd "$(dirname "$0")"
cat src/p1.js src/p2.js src/p3.js > app.js
node --check app.js && echo "app.js built"

#!/bin/bash
# Builds the site for https://alejo-end.github.io/afterhear-site/ and publishes dist/ on the
# gh-pages branch, which GitHub Pages serves.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=/afterhear-site/ npm run build
cd dist
touch .nojekyll
rm -rf .git
git init -q -b gh-pages
# the same author as the site's own commits
git config user.name "$(git -C .. config user.name)"
git config user.email "$(git -C .. config user.email)"
git add -A
git commit -q -m "deploy $(git -C .. rev-parse --short HEAD)"
git push -q -f https://github.com/Alejo-end/afterhear-site.git gh-pages
rm -rf .git
echo "published: https://alejo-end.github.io/afterhear-site/"

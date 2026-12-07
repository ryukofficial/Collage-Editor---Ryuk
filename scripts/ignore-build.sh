#!/bin/bash
# Vercel "Ignored Build Step": exit 0 = skip this deploy, anything else = build.
# A change that only touches skins.json (adding skins or changing series from
# the website) needs no new deploy: the website reads the latest skins.json by
# itself. Every other change builds as usual.
prev="$VERCEL_GIT_PREVIOUS_SHA"
[ -z "$prev" ] && exit 1
# a Redeploy of the same commit (e.g. after changing settings) always builds
[ "$prev" = "$(git rev-parse HEAD)" ] && exit 1
git cat-file -e "$prev^{commit}" 2>/dev/null || git fetch -q --depth=100 origin 2>/dev/null
git cat-file -e "$prev^{commit}" 2>/dev/null || exit 1
if git diff --quiet "$prev" HEAD -- . ':(exclude)skins.json'; then
  echo "Only skins.json changed: no deploy needed (the site loads it live)."
  exit 0
fi
exit 1

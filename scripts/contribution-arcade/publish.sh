#!/usr/bin/env bash
# Publishes generated arcade assets to the `arcade-assets` branch (created as an orphan branch
# on first run). Uses only the built-in GITHUB_TOKEN passed as GH_TOKEN. Never force-pushes,
# never touches any other branch, never prints the token.
set -euo pipefail

OUT="${1:?output directory}"
DATA="${2:?data.json path}"
BR="arcade-assets"
: "${GH_TOKEN:?GH_TOKEN is required}"
: "${REPO:?REPO is required}"

URL="https://github.com/${REPO}.git"
AUTH="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
git_remote() { git -c "http.extraheader=${AUTH}" "$@"; }

WORK="$(mktemp -d)"
if git_remote ls-remote --exit-code --heads "$URL" "$BR" >/dev/null 2>&1; then
  git_remote clone --quiet --depth 1 --branch "$BR" "$URL" "$WORK"
else
  git init --quiet "$WORK"
  git -C "$WORK" checkout --quiet --orphan "$BR"
  git -C "$WORK" remote add origin "$URL"
fi

for f in arcade-run.svg arcade-run-narrow.svg arcade-stage.svg arcade-stage-narrow.svg; do
  cp "$OUT/$f" "$WORK/$f"
done
cp "$DATA" "$WORK/data.json"

cd "$WORK"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A
if [ -z "$(git status --porcelain)" ]; then
  echo "No changes; nothing to publish."
  exit 0
fi
git commit --quiet -m "Update Contribution Arcade"
git_remote push origin "HEAD:refs/heads/${BR}"
echo "Published to ${BR}."

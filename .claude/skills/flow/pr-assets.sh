#!/usr/bin/env bash
# Uploads PR screenshots and GIFs to the orphan `pr-assets` branch, so a PR
# description can show them without adding image files to the PR's own diff.
#
# Usage: bash .claude/skills/flow/pr-assets.sh <issue-number> <file>...
#
# Files go to `<issue-number>/<file name>` on `pr-assets`; a later upload with
# the same name replaces the file. For each file it prints one line:
#   <file name> <url>
# The URL pins the new assets commit, so it keeps showing this version of the
# image even after a revise uploads a new one. Links are
# https://github.com/<owner>/<repo>/raw/<sha>/<path>. This repo is public, so
# everyone can see the images.
#
# It never touches the working tree, the index or the current branch, and
# retries when another agent pushed to `pr-assets` at the same time.
set -euo pipefail

branch=pr-assets
[ $# -ge 2 ] || { echo "usage: $0 <issue-number> <file>..." >&2; exit 2; }
folder=$1
shift
case $folder in '' | */* | .*) echo "folder must be a plain name, got '$folder'" >&2; exit 2 ;; esac
for f in "$@"; do [ -f "$f" ] || { echo "no such file: $f" >&2; exit 2; }; done

repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
index=$(mktemp)
trap 'rm -f "$index"' EXIT

for attempt in 1 2 3 4 5; do
  parent=()
  rm -f "$index"
  if git fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch" 2>/dev/null; then
    parent=(-p "refs/remotes/origin/$branch")
    GIT_INDEX_FILE=$index git read-tree "refs/remotes/origin/$branch"
  fi
  for f in "$@"; do
    blob=$(git hash-object -w -- "$f")
    GIT_INDEX_FILE=$index git update-index --add --cacheinfo "100644,$blob,$folder/$(basename -- "$f")"
  done
  tree=$(GIT_INDEX_FILE=$index git write-tree)
  commit=$(git commit-tree "$tree" ${parent[@]+"${parent[@]}"} -m "assets for #$folder [skip ci]")
  if git push -q origin "$commit:refs/heads/$branch" 2>/dev/null; then
    for f in "$@"; do
      name=$(basename -- "$f")
      echo "$name https://github.com/$repo/raw/$commit/$folder/$name"
    done
    exit 0
  fi
  echo "push to $branch was rejected (attempt $attempt), retrying" >&2
  sleep $((attempt * 2))
done
echo "could not push to $branch" >&2
exit 1

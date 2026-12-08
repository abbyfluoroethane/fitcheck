#!/bin/sh
# Runs the shadcn-svelte CLI against the local registry, with a pty so its prompts work.
# Each prompt takes its default answer (Enter).
# Usage: cli.sh <project dir> <cli args...>
dir="$1"; shift
cd "$dir" || exit 1
export REGISTRY_URL="${REGISTRY_URL:-http://127.0.0.1:4873/registry}"
(while sleep 2; do printf '\r'; done) | script -qec "npx --yes shadcn-svelte@1.8.2 $*" /dev/null

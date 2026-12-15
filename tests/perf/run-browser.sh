#!/usr/bin/env bash
set -euo pipefail
root="${1:?Pass a results directory with baseline/editor.html and candidate/editor.html}"
for i in 1 2 3; do
    versions=(baseline candidate)
    if [[ $i == 2 ]]; then versions=(candidate baseline); fi
    for v in "${versions[@]}"; do
        echo "$v $i"
        node tests/perf/browser.cjs "$root/$v" "$i" > "$root/$v/browser-$i.log"
        grep -E 'drag and edit|ms: [0-9.]+,$' "$root/$v/browser-$i.log"
    done
done

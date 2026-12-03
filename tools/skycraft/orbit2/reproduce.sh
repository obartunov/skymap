#!/bin/sh
# Requires the already installed Python stack listed in requirements.txt; no network.
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
out=${1:?output directory required}
mkdir -p "$out"
out=$(CDPATH= cd -- "$out" && pwd)
export OPENBLAS_NUM_THREADS=1
python "$here/run.py" "$out"
python "$here/verify.py" "$out/teacher.json" > "$out/verify.json"
for arc in 34 182 365; do python "$here/profile.py" "$out" "$arc" > "$out/profile-$arc.json"; done
python "$here/next-observation.py" "$out/profile-34.json" > "$out/next-observation.json"
python "$here/sensitivity.py" "$out"
python "$here/accept.py" "$out" > "$out/accept.json"
python "$here/view.py" "$out" "$out/orbit-lab.html"
node "$here/view-test.mjs" "$out/orbit-lab.html" > "$out/view-test.log"

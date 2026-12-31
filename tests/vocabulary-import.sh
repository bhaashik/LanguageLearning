#!/usr/bin/env bash
# Local integration only. The adjacent Data checkout must support Phase 5E.
set -euo pipefail
work=$(mktemp -d)
echo "Creating synthetic course in $work"
data="$(cd ../LanguageLearningData && pwd)"
FIXTURE_DIR="$work" node "$data/tests/import.mjs"
(
 cd "$work"
 node "$data/vocabulary/import.mjs" build 1.1.0 ml.csv fr.csv
)
course="$work/vocabulary-work/v1.1.0"
# Only this synthetic test fixture is trusted automatically.
digest=$(sha256sum "$course/index.json" | cut -d' ' -f1)
npm run build
cp -r dist "$work/old"
trap 'npm run build' EXIT
if node scripts/build.mjs --course "$course" --pin 1.1.0 "$(printf '%064d' 0)" 2>"$work/rejection"; then
 echo 'An incorrect pin passed validation'
 exit 1
fi
grep -q 'Unrecognized index' "$work/rejection"
cmp dist/course-bundle.js course-bundle.js
node scripts/build.mjs --course "$course" --pin 1.1.0 "$digest"
VOCABULARY_TEST=1 COURSE_DIR="$course" python3 tests/course-install.py "$work/old"

# Using course data in Bhaasa

The learner supports the LanguageLearningData core package through course reader v1. The initial 1.0.0 snapshot is a local integration candidate. Rights clearance is pending. Keep candidate builds local. Normal builds use the original curriculum unless the user has installed a pinned core on this device. No public package URL is enabled.

## Build locally with Node 24

Use sibling checkouts named LanguageLearning and LanguageLearningData. The compatibility workflow pins the producer at 193118a3bcf4e9382dbfebb6881a05ec985fd5e0. From LanguageLearning, create the candidate once, or verify an existing copy.

```sh
(cd ../LanguageLearningData && node publishing/release.mjs build 1.0.0)
(cd ../LanguageLearningData && node publishing/release.mjs verify course-releases/v1.0.0)
npm run test:course
npm run build:course
python3 -m http.server 8080 --directory dist
```

For a different source path, append `-- /path/to/v1.0.0` to the npm commands. Serve dist/ to try the embedded pack. The development server serves source files. Run `npm run build` to restore the ordinary build output. The course command validates the package before replacing dist/. Never distribute a candidate dist/ directory.

## Install or revert

Use **Progress → Course data** to select the original index.json and its matching core ZIP together. The file picker accepts only versions pinned in the app. Installing reloads the app on the same origin. Use **Restore previous course** to switch back or **Use original lessons** for the bundled legacy curriculum. A second tab must reload before committing another switch.

Installation keeps one previous selection in a single IndexedDB transaction in bhaasa.courses.v1. Browser storage limits apply. If the current pack cannot be verified, the learner tries the prior selection, the embedded package if present and finally the original lessons. These operations do not migrate or erase progress, private recordings, settings or the private audio repository cache. Keep regular personal backups. A separate origin has separate browser storage.

## Update policy

Pin the exact SHA-256 of index.json in course-reader.js after independent review. Keep prior pins for rollback. The current pin allows local testing only. Add a download URL to the newest pin only after release clearance. Use a trusted HTTPS release directory ending in a slash with cross-origin access to index.json and its core ZIP. The update button is opt-in. An index supplied by the user cannot authorize a new version. File checks also cover the whole ZIP, manifest, individual payloads, lesson references, course IDs and item ordering.

## Reviewed practice

The original 1.0.0 index contains only the core. To try real practice locally, build a new release with reviewed Studio work as described in LanguageLearningData/publishing/README.md. Verify it there and independently check the questions. Add its version and index digest to the learner pins in course-reader.js, then rebuild. Do not pin an untrusted index.

In Progress → Course data select index.json, its core ZIP and one or both matching language practice ZIPs together. A new installation replaces the full selection. Core-only installation removes the optional questions from view. Rollback restores the previous selection. Embedded builds and HTTPS downloads remain core-only.

Choose the course language and open Progress → Reviewed practice. Each submitted catalog answer updates the existing review schedule immediately. Set position is temporary. Number questions are unscored in learner history. Lesson quizzes remain independent. Learner authoring features remain available. Keep the original catalogs and their specialized indexes through the compatibility period.

## Approved course audio

Build and verify a private release in LanguageLearningData using approved PCM WAV archives. Pin its index only in a trusted private build. Select the index, core, any practice sets and up to one audio package per collection together. The entire selection is checked and saved as one course. Allow space for the current and previous selections. Large packs require additional memory during verification.

Choose **Audio Library → section → Audio source → Approved course audio**. Select the language, voice and range as usual. Missing slots stay unavailable. Changing the source returns to personal or repository recordings. A course pack is playback-only and does not replace ordinary lesson voices, private clips or the independent BhaasaAudio library. Switching to a course without the pack removes it from active playback. Restoring the previous course can make it available again. Rollback is not secure deletion.

The public build contains no private pins or recordings. Do not distribute private course archives or their indexes through Pages.

## Tests

Run `npm test` for the regular suite and `npm run test:course` for comparisons against the producer. With Chromium and Python Playwright installed, run `python3 tests/course-install.py` after building with the candidate. Optionally pass a previous learner dist/ as the first argument to seed progress using the older app. Set COURSE_DIR to override the package location.

After an ordinary build, run `python3 tests/course-practice.py` with the sibling Data checkout. The test pins a synthetic release only in a temporary copy.

## Private vocabulary candidates

Use Phase 5E in the Data repository to prepare a private candidate from trusted accepted CSVs. Independently verify the contents, version and SHA-256 of index.json before pinning. The public app never accepts a digest supplied by an uploaded file. A local operator can add explicit pins to a **private** build.

```sh
npm run build:course -- ../LanguageLearningData/vocabulary-work/v1.1.0 --pin 1.1.0 REVIEWED_INDEX_SHA256
```

Replace the placeholder with the reviewed lowercase hex digest. Repeat the pin flag with each previous private version and its digest to keep those versions available for rollback. Built-in pins remain trusted. A wrong digest stops the build before replacing dist/. Keep dist/ private and run npm run build to restore the ordinary build.

The selected core becomes the default on a fresh profile. Existing local course selections take precedence. Use **Progress → Course data** to install the matching index and ZIP on an existing profile. Check the appended lessons in Learn and search the Words categories. Existing words reuse the same practice history. Review new recording assignments in Audio Library. No recorded media is supplied by a vocabulary CSV. Stored personal recordings stay separate. Older version-specific practice and audio packs require their matching core and remain available by restoring that course.

Run `bash tests/vocabulary-import.sh` with the sibling Phase 5E Data checkout, Node 24, Chromium and Python Playwright. It builds a disposable two-language fixture, checks wrong-pin rejection, exercises offline installation, practice and rollback and restores the standard build.

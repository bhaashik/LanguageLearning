# Bhaasa learner changelog

## Phase 5E · Approved vocabulary import · Unreleased

- Support explicitly pinned private vocabulary builds and display reviewed pronunciation, sense and example text. Check the word recording order and four voice tracks. Added offline upgrade, quiz, history and private recording tests for Malayalam and French.

## Phase 6A · Guided recall pilot

- Added optional five-word units with recall, immediate feedback, self-rating, scheduled review, back, skip and resume. Both modes share existing progress. Pilot builds can select 50 existing words per language from a local Data export.
- Added offline browser checks for unit transitions, review, language-specific bookmarks and responsive layouts.

## Phase 5B · Additive vocabulary reader

- Accept appended vocabulary and lesson sets with reserved language-specific IDs. Preserve previous item identities, text, meanings and lesson membership. Retain supplemental scores and review counts through rollback and backup merging.
- Added tests for added vocabulary, duplicate and missing IDs, rollback and guide bookmarks.

## Phase 4G · Approved course audio

- Install optional approved PCM WAV packs with their pinned core and practice sets. The Audio Library offers offline playback by collection, language and voice. Course clips stay out of personal recording storage, backups and exports.
- Added synthetic tests across 11 collections and browser checks for playback, private recording isolation, history and rollback.
- Documented the [vocabulary and guided learning plan](docs/LEARNING-PATH.md).

## Phase 4F · Reviewed practice

- Added post-deployment checks for the published course UI and navigation in both languages at phone, tablet and desktop widths.

- Added optional Malayalam and French practice ZIPs alongside a pinned core. Reviewed sets work offline in Progress, update review history for catalog items and roll back with the course. Existing lesson quizzes remain available.

## Phase 4E · Core package integration

- Added a reader for the pinned LanguageLearningData 1.0.0 core candidate. The opt-in build validates it before replacing build output. The original curriculum stays available and regular builds exclude the candidate.
- Connected lessons, vocabulary, construction units, sound topics, recording selections, numbers and tracing to the package through the existing catalog interface.
- Added offline installation and rollback under Progress → Course data. The app validates the index, package, payloads and learner IDs before committing a change. Course snapshots use storage separate from progress, private recordings and backups.
- Added compatibility checks for the pinned producer build, malformed packages, interrupted writes, offline recovery and both languages. Practice and audio supplements are outside this core reader. The existing private audio library remains available.

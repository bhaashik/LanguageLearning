# Bhaasa learner changelog

## Phase 4G · Approved course audio · Unreleased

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

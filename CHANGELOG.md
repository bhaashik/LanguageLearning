# Bhaasa learner changelog

## Phase 6E · Guided review sessions · Unreleased

- Start a short review from the guided course dashboard. Practise up to eight unique due cards, oldest first, or see when the next card is due.
- Retry missed checkpoint questions separately. Targeted practice updates recall while keeping the best lesson score and course bookmark intact.

## Phase 6D · Guided lesson checkpoints

- Offer an optional quiz after rating the last card of a lesson. Continue directly, take the quiz, or dismiss the latest checkpoint. Quiz results show the best score and link back to the saved course position.
- Preserve the existing 80% completion threshold, recall schedule and lesson IDs. Keep the latest checkpoint in progress exports and across course rollback.

## Phase 6C · Automatic spaced reviews

- Guided courses now mix in one due review after at least three course ratings. The oldest eligible card comes first. The next course card and the two most recent answers are excluded.
- Resume the course after a review or return without rating. The review position, rating counter and choice of automatic or manual reviews survive reloads and progress exports.
- Show the next review interval after a rating. Existing review dates, quiz scores and recordings require no migration.

## Phase 6B · Guided course and Phase 5F support

- Follow the current Malayalam or French lesson sequence with automatic transitions, back, skip, lesson selection and due reviews that return to the saved card. Ratings share the existing recall schedule. Lesson quiz scores and the 50-word pilot remain independent.
- Use matching reviewed prompts, hints and optional approved word audio from installed courses. Keep course bookmarks in local progress and backups, including during rollback.

## Phase 5E · Approved vocabulary import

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

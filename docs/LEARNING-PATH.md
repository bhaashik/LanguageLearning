# From frequent words to guided learning

## Release order

1. Keep the original lesson browser available as **Explore**. The published 4E and 4F readers support pinned local core and practice packages. They do not ship a new curriculum.
2. Verify 4G with synthetic material, then privately audition real approved packs on a low-storage phone. Check first and last slots, mismatched releases, language changes, rollback, private backup and offline playback. Keep private packs out of Pages.
3. Pilot 50 high-frequency words per language before scaling to at least 500 reviewed headwords each. Prototype the first guided unit on the pilot. Expand in batches after checking learner retention and editorial workload.

## 5A · Choose and audit the vocabulary

**Fastest route.** Start with the pre-counted [OpenSubtitles 2018 frequency files](https://github.com/hermitdave/FrequencyWords/tree/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018) for [Malayalam](https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/ml/ml_50k.txt) and [French](https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/fr/fr_50k.txt). Both downloads contained 50,000 rows. Subtitles favour spoken dialogue, informal forms and names. Label the frequency domain. A balanced general-language ranking would need a second corpus. Counting an original corpus gives better control over register but requires more sourcing, cleaning and tokenization. Use model assistance for drafting examples only. Model guesses cannot supply reproducible frequency counts.

The [source README](https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/README.md) specifies CC BY-SA 4.0 for content. Preserve authorship, URLs, release, changes and license. Keep the derived list separately attributable and check redistribution and share-alike compatibility before inclusion. No source lists are bundled here.

| Current catalog | Word rows | Unique forms | Matches in first 500 | Matches in first 1,500 |
| --- | ---: | ---: | ---: | ---: |
| Malayalam | 129 | 128 | 33 | 59 |
| French | 76 | 76 | 48 | 64 |

Measured against Studio data.json using kind=word, Unicode NFC, lowercase and exact surface matches. No phrase splitting or lemmatization. These counts describe overlap, not verified meanings. The top 500 have 467 and 452 unmatched forms respectively. Existing words outside that range should stay.

**Proposed import in LanguageLearningData.** Read the first 1,500 rows per language into a private review CSV. Split on the final space. Save raw form, frequency, rank, normalized form, lemma, sense, part of speech, course ID, matched item ID, section, example, English gloss, pronunciation, provenance, decision and reviewer. Expand the range until 500 distinct useful headwords pass review. Preserve raw ranks when grouping variants. Report coverage of the raw top 500 separately from headword totals.

- Malayalam needs explicit review of chillu and virama variants such as ഞാൻ and ഞാന്, detached suffixes, inflections, compounds and spoken forms. NFC alone leaves variants distinct. Keep useful inflections as examples.
- French needs accent preservation, elisions, contractions, grammatical gender and verb forms. Link forms to the headword and keep ambiguous senses separate.
- Reject fragments, noise, names with no teaching purpose and unsuitable material. Record the reason and replace from the next rank. Retain frequent function words. Teach them in short examples.
- Match by form and sense before creating IDs. Link existing entries to multiple lessons. Put content words in thematic Words lessons, pronouns and particles in Grammar, and example turns in Phrases and Constructions. Link to Sounds and Script where relevant. Group by communicative goal within frequency bands.

## 5B · Ship additive content safely

The 4E reader currently requires exact ID order. Extend the reader and backup validator before expanding the catalog. Require every legacy ID, stable meanings for the same sense and stable recording slots. Append new IDs independent of rank. Keep guided ordering separate. Test Studio task batches at partially filled boundaries and invalidate stale reviews. Never silently drop progress for newer IDs on downgrade. Retain it by course and item ID until the item returns, including on backup round trips. Preserve recordings by target and voice. Test this on both sides of a rollback.

Pilot 50 reviewed headwords in each language, then 150, 300 and 500. For each batch, check glosses, pronunciation, distractors, rights and duplicate senses. Rebuild the Studio catalog, plans and packages, test them in the learner, and pin only independently verified releases. Missing audio should leave reading and recall usable.

## 6 · Guided and Explore modes

**One app and one history.** Offer Continue, Start from basics, Choose a unit and Explore. Default returning users to their current experience until they opt in. Guided mode reads a versioned sequence of unit and activity IDs from Data. The learner owns scheduling, playback and navigation. Persist the current step, last guided position and preferences separately for each course. Include them in backups with defaults for old files.

| Stage | Activities | Example checkpoint |
| --- | --- | --- |
| Foundations | Hear and distinguish sounds, letters, tracing and short greetings | Recognize and produce a greeting |
| Everyday words | Pictures or meanings, audio, recall in both directions | Identify objects and ask for one |
| Patterns | Pronouns, verbs, word order, negation and numbers | Ask and answer a simple question |
| Conversations | Short exchanges, listening, speaking and writing | Complete a shopping or travel exchange |
| Independent use | Graded passages, longer listening, retelling and free responses | Explain an unfamiliar passage in new words |

Advance by default after feedback and completion, with Pause, Back, Replay, Skip and a visible course outline. Provide a manual advance preference and respect reduced motion. Pause for recording, permission prompts and unresolved answers. Never start the microphone automatically. A missed goal suggests a short remedial loop. Allow free navigation without awarding unearned completion. Exploring temporarily must not overwrite the guided bookmark.

**Example 10-minute session.** Start with up to eight due items. Introduce three to five new words in a short dialogue, play available audio, then ask for unaided recall before revealing options. Mix old and new items and end with a transfer question. Start with the existing 80% lesson threshold as a configurable progression rule. Offer extra review when overdue work accumulates. Keep course completion separate from delayed retention.

**Scheduling.** Reuse repetition.js and recordAnswer across modes. Correct due recalls currently advance through 1, 3, 7, 14 and 30 days. Early correct repetitions do not advance the interval. Misses become due immediately. In Guided mode retry after two or three intervening prompts with corrective feedback. Do not double-count hints, playback or retries as independent mastery. Keep the 30-day maintenance interval initially. Evaluate longer intervals or adaptive scheduling only after measuring delayed recall. These are starting parameters, not experimentally universal intervals.

Evidence for the design includes [Cepeda et al. on distributed practice](https://doi.org/10.1037/0033-2909.132.3.354) and [Roediger and Karpicke on retrieval practice](https://doi.org/10.1111/j.1467-9280.2006.01693.x).

**Pilot acceptance.** Run one unit in each language with simulated dates, offline restarts, skip/back, mode switching, keyboard and screen-reader checks, missed days, backup restore, language changes and package rollback. Compare first-attempt delayed recall after 7 and 30 days, due backlog, session completion and abandonment with Explore. Keep measurements on-device by default. Expand only after progress and recording invariants pass and learner testing shows the next action is clear.

## Local pilot status

The learner accepts appended word and lesson IDs following the naming rules in the Data vocabulary guide. Existing lesson membership and vocabulary meanings are checked. New release pins still require independent review, including recording order and continuity of IDs across supplemental versions. Existing public versions predating this reader do not have these downgrade protections.

Choose **Guided practice** from Learn. Standard builds select 50 existing word items in catalog order. A local build can use the optional pilot.json from the Data extraction command. From LanguageLearning run `node scripts/build.mjs --pilot /path/to/pilot.json`, then `python3 tests/guided.py`. Keep the derived order private pending licensing review. Run `npm run build` for the standard build.

The prototype teaches recognition through self-rated recall. Check the meaning before rating. An answer advances one word, including across unit boundaries. A due-word detour returns to the interrupted word. Skip and Back leave the score unchanged. The guide bookmark is saved per language. Existing lessons stay accessible, and rating a word does not award lesson completion. The full foundations-to-advanced sequence, automated lesson checkpoints and human review of new vocabulary remain future work.

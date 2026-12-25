# Numbers 1–100

Open **Numbers 1–100** in the app navigation. This Malayalam–English course is available from either learning language and in the shared web app used by the desktop/mobile wrappers.

Use **Download the full list (CSV)** for a spreadsheet containing all 100 entries and glosses. Each entry shows decimal digits, Malayalam digits, English, Malayalam script, broad IPA, IAST with Malayalam extensions, a plain Roman pronunciation aid, and meaning glosses. Compound glosses separate the tens stem, optional joining `y` (`LINK`), and the unit. Irregular teens are glossed as complete words, rather than given an invented segmentation.

## Listening and recordings

Use **First**, **Previous**, **Next**, **Last** or **Go to entry** to browse without making requests. Turn on **Play when I move** to hear each selection. Choose **Select only this entry** or set both ends of the range using the entry labels. A speaker on an ordinary lesson card plays only that item.

The default order is **Malayalam male → Malayalam female → English male → English female → next number**. Defaults are 0.7 seconds between voices, 1 second between languages, and 2 seconds between numbers. The last number has no trailing pause. Adjust these in playback settings; the between-number pause must remain longer than the other pauses. Settings and their last-save time stay on the current device.

- **Gemini service & saved recordings** uses the active Malayalam speech profile in Connections & models. It supports the authenticated Gemini gateway and direct Firebase AI Logic. Charon is the male voice; Kore is the female voice. Both read Malayalam and English. The selected model is preserved.
- **Play selected range** (or **Listen to…**) plays saved matching clips first and generates missing clips. Playback waits for each clip to finish before the pause starts.
- **Generate & save range** generates missing clips in order. The default uses four clips per number (400 for the whole course). For smaller quotas choose a single voice and start with **Generate & save entry**. Your provider's quota/billing applies. Existing matching clips are skipped, so restarting a stopped or failed range resumes it. Completed clips stay in IndexedDB.
- **Download WAV** combines saved clips in the displayed order and includes actual silence for the configured pauses. Each number has its own download; the range download combines multiple numbers. Generate the range first. Large exports are limited to 100 MB; choose a smaller range if necessary.
- **Export recordings ZIP** creates a Bhaasa audio backup with separate, labelled recordings. **Import recordings ZIP** restores matching number content, without replacing existing clips. Malayalam and English are stored separately. The ZIP retains provider, model, voice, gender, text, and recording origin.
- **Device voices** reads aloud without creating files. Select distinct male/female voices for each language after checking their sound; the app cannot reliably detect device voice gender. Some installed voices still need internet. Missing voices are reported explicitly.

Use **Saved recordings only** to hear saved voices with no new requests. WAV and ZIP export can also use saved clips without a connection. If some are missing, confirm a partial export or generate the rest. A partial WAV skips missing clips.

New cloud requests start at least 22 seconds apart by default within the current section. Adjust the interval for your quota. Playback pauses are separate. A gateway HTTP 429 indicates a rate or quota limit. Bhaasa waits for Retry-After when available (otherwise 65 seconds) and retries once for waits up to two minutes. Longer waits or a second failure require resuming later. A daily quota may require waiting for a reset. A timeout is reported separately.

Stop cancels the current playlist and pending gateway request. Navigating away, hiding the page, or pausing the native app also stops it. A direct Firebase SDK request already in flight may finish remotely; it is not saved or played after cancellation. Device settings and recordings are not synchronized across devices: export a backup before clearing browser data.

## Existing Firebase gateway: enable English

The older deployed gateway only allowed Malayalam and French. This revision adds English (`en`, `en-US`, `en-GB`, `en-IN`) and reports Charon/Kore alongside the configured Gemini voice. Direct Firebase AI Logic also uses the correct English reading prompt. Publishing GitHub Pages does **not** deploy Cloud Functions.

Use your existing authenticated Cloud Shell checkout and Firebase project. Keep your existing secrets and settings; do not initialize Firebase again. From the updated repository root:

```sh
git pull --ff-only origin main
npm run firebase:build
npm ci --prefix firebase/functions
cd firebase
npx --yes firebase-tools deploy --config "$PWD/firebase.json" --only functions:bhaasa --project bhaashik-apps
```

Use Node 22 for the existing Functions runtime. See [the gateway deployment and verification instructions](../firebase/README.md). After deployment, try **Listen to 1**. Check the two Malayalam voices and the two English voices, then generate a small range before the full list. An HTTP 400 on English with an older gateway displays an update instruction; already generated Malayalam recordings are retained. No provider credentials or gateway access codes are included in the static build or audio exports.

## Transcription conventions and sources

These are teaching transcriptions, not a claim of native-speaker validation. Regional and speaker variation is expected; review synthetic speech and IPA with a Malayalam speaker.

- Malayalam number words and the compound patterns follow [SMC's Malayalam morphology analyser: Cardinals](https://morph.smc.org.in/cardinals.html). We use the full linking variants consistently (`ഇരുപത്തിയൊന്ന്`); shorter variants such as `ഇരുപത്തൊന്ന്` are also common. We use `ഒമ്പത്`, `നാല്പത്`, and `എൺപത്` consistently; other established spellings exist.
- IAST is extended for Malayalam: `ḻ` represents ഴ, `ṟ` represents റ, and `ŭ` represents the reduced final vowel. The broad IPA uses `/ɯ/` for that vowel; actual realizations can be more central. IPA preserves vowel and consonant length, retroflex consonants, dental consonants, and the alveolar geminate in `റ്റ`.
- Plain Roman deliberately has no diacritics. `aa/ee/oo` indicate long vowels where used, `zh` approximates ഴ, and `th` represents a dental t/d sound, not the English sound in “thin”. It cannot encode all Malayalam contrasts; use IPA and audio for those.
- [Google's Gemini TTS voice documentation](https://docs.cloud.google.com/text-to-speech/docs/gemini-tts) identifies Charon as male and Kore as female. These are synthetic voices, not human recordings.

The written course is included in the service-worker cache. Audio generated on a device is saved separately in IndexedDB; it is never uploaded to the repository automatically.

## Recordings in other sections

In either language, expand **Listen & save recordings** near the top of Writing system, Sounds, Words & phrases, Grammar, or Useful constructions. Open the numbered list to check the order or listen to one entry. The range covers the full list by default. Each list remembers your last range on this device.

- Writing system includes all letters and signs. The Syllables tab lists forms for the selected base. English voices read the Roman guides, so check isolated sounds with a fluent speaker.
- Sounds follows the contrast examples in order.
- Words & phrases includes all entries even when a search or category is active.
- Grammar uses the example sentences. Useful constructions offers both the complete list and the examples within each unit.

Choose **Generate & save range**, then **Download range WAV** for one recording with both voices in the learning language followed by both English voices for each entry. Use **Export recordings ZIP** for separate clips. If a download exceeds 100 MB, choose a shorter range. Device voices support playback only.

## Playback with separately recorded files

In Numbers or a main section, open **Listen & save recordings**. Choose **Load test recordings** once while connected to load that section and select all four voices. The included eSpeak NG clips are synthetic playback tests. Pronunciation has not been reviewed. They stay separate from Gemini and personal clips.

For your own recordings, set the first entry, choose the language and voice under **Supply your own recordings**, then select one MP3 or WAV per entry (up to 20 MB each). Number filenames in order, such as 001.mp3 and 002.mp3. Review the file assignments before confirming. Repeat for each available voice with the same starting entry. For a continuous track, use the Audio Library splitter. Replacing a supplied voice also affects the same item wherever it appears.

Choose **My supplied recordings** or **Synthetic test recordings** for offline playback. Missing voices are skipped. Use **Play selected range**, or enable **Play when I move** and use the navigation buttons. Stop ongoing playback before jumping. **Download range WAV** combines available clips with pauses. To transfer individual clips, export a recordings ZIP, import it on the other device and select the same audio source.

## Audio Library and continuous tracks

Open **Audio Library** and choose **Sounds of the language** for the Malayalam pilot. The main language selector changes courses. Numbers always uses Malayalam and English.

1. Choose **Download recording plan**. Each voice folder has a plain reading script and individual prompts. The ZIP includes the manifest, CSV review sheet and a provider-independent JSONL work list. Check the English suggestions, especially when the displayed gloss includes alternatives.
2. Record one script at a time in a quiet room. Read each line once with two seconds of silence between lines. Keep the original. Start a new track for each voice.
3. Expand **Split a continuous recording**, select the matching voice and file, then **Detect pauses**. The app decodes locally to mono 24 kHz audio. Use a track under 50 MB and 15 minutes. Shorter sessions may be necessary on memory-limited phones.
4. Check the count and listen to every segment. A correct count cannot verify spoken content. Lower the threshold for soft speech, raise it for background noise or increase minimum silence to keep internal pauses. Detect again to reanalyse. Use **Undo** to revert edits. You can trim with start and end times, merge, split or remove extra segments. If speech is missing, append a separate file and reassign entries. Check assignments again after changing the count. Supplemental clips use times relative to their own file.
5. Download timings if desired. This JSON is a reference for editing. Keep the original audio separately. Leaving the page discards unsaved edits.
6. **Approve and save clips** requires exactly one valid segment per entry. Confirm to replace only this supplied voice for those items, including shared items elsewhere. Other voices and generated recordings remain separate. Export your existing clips first if you need both versions.
7. The app selects **My supplied recordings** and the full range. Use the individual voice buttons or **Play selected range**. Missing voices are skipped. First, Previous, Next and Last interrupt saved playback. Enable **Play when I move** to hear the new entry automatically. Speed and repeats affect listening only. The learning section reads the same saved clips.

For an entire collection of plans run `node scripts/recording-plans.mjs /path/to/output`. The combined ZIP contains the section folders and a deduplicated work list using the first occurrence of each voice and target ID. Review context and pronunciation before use. No speech service is contacted. To test without a microphone, load synthetic recordings, select only the Malayalam male voice and export a range WAV with a two-second entry pause.

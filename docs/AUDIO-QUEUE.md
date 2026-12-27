# Malayalam Sounds · Gemini recording queue

Generate 52 WAVs, one request per clip, independently of the learning app. Uses Charon and Kore in Malayalam and English for each of 13 entries, beginning with കുടം and pot. The currently configured model defaults to `gemini-2.5-flash-preview-tts`. This is a local sequential worker. It does not submit a Google Batch API job. No Firebase change or new app installation is required.

## Windows quick start

1. Install Node.js 22 or 24 from https://nodejs.org/ if needed. Extract the complete runner ZIP to a writable folder. No npm install is needed.
2. Double-click **Start or resume.cmd**. On macOS or Linux run `node scripts/audio-start.mjs` from the extracted folder.
3. Enter the same HTTPS gateway base address and access code used in Bhaasa. Omit /api/speech. Alternatively press Enter at the URL prompt and enter a Gemini Developer API key from a free-tier project. The hidden prompt does not save credentials. Use only a gateway you trust. Never put a Google key in the gateway token field.
4. Choose option 1 to test one request, then start again in the same folder. Choose 2 to use the available budget or 3 to wait across days. Keep the computer awake and terminal open for automatic continuation. Ctrl+C stops the worker. Start it again in the same folder after interruption.
5. For manual review, select Malayalam and open **Go to → Audio Library** on mobile or **Audio Library** in the desktop sidebar. Select Sounds of the language, choose **Review & approve**, then **Import pilot ZIP**. Choose `recordings/ml-phonetics/ml-phonetics.zip`. Repeat as more clips arrive. Approval does not publish recordings.

6. For playback, open **Audio Library → Sounds of the language** with Malayalam selected. Under **Listen & save recordings**, use **Import recordings ZIP** with `recordings/ml-phonetics/ml-phonetics.zip`. Select **Saved recordings only**. Import again later to add missing clips. Import keeps existing matching clips. Verify pronunciation before sharing. Use the individual WAVs for review.

## Limits and recovery

Eight attempts per rolling 24 hours and at least 65 seconds between starts are local defaults. They are not guaranteed Gemini quotas. Check the selected project's limits and billing in Google AI Studio. Reduce the budget to allow for other usage. A project with billing enabled could incur charges. Do not run multiple output folders against the same project concurrently. At eight attempts per window, 52 first-try successes need seven windows.

Timeouts, network errors, HTTP 408, 429 and common 5xx responses keep the same clip pending. The worker waits at least 65 seconds then 130 seconds, respecting longer Retry-After and Gemini RetryInfo values if forwarded. Explicit daily quota failures wait at least 24 hours. Three consecutive transient failures cause at least an hour of cooldown. Without --watch, long waits or budget exhaustion pause the run. Resume preserves the deadline. A timeout can consume quota even if no audio arrived. The existing gateway may return only an HTTP code. If English returns 400, check gateway support for en-US or resume with a direct Gemini key. For 401/403 correct credentials or permissions first.

WAVs, the ordered plan, an importable partial ZIP, and state.json with attempt times, errors and checksums live in `recordings/ml-phonetics`. Keep the whole folder together. The ZIP is refreshed after each success. Verify checks files and rebuilds the ZIP without spending quota. Move a damaged or rejected WAV outside the folder and resume to regenerate it. Preserve your original before replacing a file. Keep the default model and plan fixed within a folder. No review status is implied by successful generation.

## Command line

Use a local secret manager to supply GEMINI_API_KEY or BHAASA_GEMINI_API_KEY for direct calls. For the gateway set BHAASA_GATEWAY_URL and BHAASA_GATEWAY_TOKEN. Gateway mode takes precedence. The direct path sends the recording plan prompt. The gateway applies its own reading instructions to the spoken text. Do not commit secrets. Run from the project root or runner folder.

```
npm run audio:status
npm run audio:generate -- --limit 1
npm run audio:resume -- --daily 8 --gap 65 --timeout 120 --watch
npm run audio:verify
```

The same commands work as `node scripts/audio-run.mjs resume --daily 8 --watch`, etc. Times are seconds. --limit counts requests including retries in this invocation. --out sets a folder. --model changes the model ID and must be supplied on every command for that folder. Exit codes are 0 for successful checks or completion, 2 for an incomplete paused generation run and 1 for a failure. Launch a background job using your OS scheduler with the same working directory and credentials if desired. Only one worker may own a folder. No keys are included in the generated ZIP or state.

## Review and regenerate · Malayalam Sounds

Keep your existing generator folder. Stop the old worker with Ctrl+C before extracting updated program files over it. Leave the recordings directory intact. Do not run a second generator against the same project while regenerating.

1. Double-click **Review recordings.cmd** on Windows. On other systems run `node scripts/audio-review.mjs` from the extracted directory and visit http://127.0.0.1:4267/ in the same browser profile each time. Leave the terminal open during review. The server listens on this computer only. Alternatively, **Review recordings.html** supports manual ZIP selection in browsers that permit local file storage.
2. Click **Load latest generator ZIP** after the first clip arrives and again when more arrive. You can keep reviewing while generation runs. Manual import accepts the generator's partial or complete ml-phonetics.zip. The separate app interface is under **Audio Library → Sounds of the language → Review recordings** with Malayalam selected.
3. Select a recording set. Each of the 52 slots shows Missing, Pending, Approved, Rejected or Outdated. Play the recording and compare it to the expected speech, language and voice. Check clipped words, extra commentary and pronunciation. Add optional notes and choose **Approve** or **Reject**. Use **Return to pending** to reconsider. Automatic advance takes you to the next pending clip. The filter lets you revisit rejected ones.
4. Choose **Export review CSV** to retain a report for the selected set, including notes. **Export approved ZIP** includes only the approved audio and playback metadata, without private notes. Import this ZIP into Bhaasa and choose Saved recordings only for generated voices. The ZIP does not mark clips approved in another review library.
5. To redo one generator clip, choose **Rejected** under Show, select the exact take and click **Download regeneration request**. Stop the generation worker with Ctrl+C. Run **Regenerate rejected.cmd** or `node scripts/audio-start.mjs --rejected` from the original generator directory. Paste the JSON file path and supply the same connection and budget. Choose 1 for a single attempt or 2 for bounded retries. The command-line alternative is `npm run audio:resume -- --rejected "path/to/request.json" --limit 1`. If interrupted, use the same JSON again. Normal generation never retries rejected clips on its own.
6. Reload the latest ZIP after success. The new recording is pending and needs a new decision. The generator archives the rejected WAV under recordings/ml-phonetics/rejected. A mismatched or stale request cannot replace a different take. Earlier successful clips, the rolling request budget and retry deadlines are preserved. Resume the remaining missing clips with **Start or resume.cmd**.

Reviews are local to the browser profile and origin. The standalone launcher, HTML file and main app have separate storage. Pick one place to review and export the report before clearing storage or replacing clips. A report is a snapshot, not a restore file. Imported approvals on other devices are never overwritten by a regeneration request.

The main app also offers **Regenerate this clip now** for a rejected Gemini recording with the matching gateway and model. This sends one request after confirmation, outside the runner's budget, and updates only the local app copy. Use the standalone request instead for a shared generator archive and its quota controls. Supplied personal recordings can be reviewed and replaced manually. No recording is published automatically.

## Phase 6 · Private approved library

**Set up once.** Install Node 22 or 24 and [GitHub CLI](https://cli.github.com/) on the publishing computer. In a terminal run `gh auth login --hostname github.com` and sign in as bhaashik. Run **Set up private repository.cmd**, or `node scripts/audio-repository.mjs setup`. This creates bhaashik/BhaasaAudio as a private repository if missing and adds a README if missing. If this empty repository already exists publicly, type PRIVATE when prompted to change its visibility. Publishing refuses public repositories and repositories with Pages enabled. Leave GitHub Pages disabled on the data repository. You can also create the private repository through GitHub and run setup to initialize it.

**Publish a snapshot.** Keep your existing recordings directory when upgrading the generator. In the updated reviewer load the latest ZIP, approve the intended clips and choose **Export approved ZIP**. Use the same review browser and origin as before. Re-export with Phase 6 if you have an earlier approved ZIP. Old exports and ordinary generator ZIPs lack the new approval marker. If necessary import the older file for review and approve its clips. The marker helps prevent accidental uploads. Repository writers remain responsible for approval and recording rights.

Use **Publish approved.cmd** or `node scripts/audio-repository.mjs publish "path/to/ml-phonetics-approved.zip"`. Check the count before typing PUBLISH. This uploads a full snapshot of the selected recording set, not an incremental merge. Include all earlier clips still wanted. No reviewer notes, queue logs or credentials are included. The previous version stays in private Git history. The pilot supports one pack up to 90 MB. No credentials should ever be added to either repository.

**Listen on a learning device.** In GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens, create a short-lived token with only BhaasaAudio selected, Contents read-only and the automatic metadata access. Use a separate token for each authorized device if practical. Never enter a write token, the publisher’s CLI token, a gateway code or a Gemini key here.

In the updated Bhaasa app select Malayalam → Audio Library → Sounds of the language → Approved recordings. Enter the read-only token and select **Load online for playback**. This retrieves the pack directly from the GitHub API, verifies it and selects the approved library for navigation and playback. The app clears the input and does not store the token. Re-enter it to check for updates. No Firebase deployment is needed.

**Save for offline use** keeps the full current pack in this browser profile, separately from user recordings and backups. An update replaces the old offline snapshot only after confirmation. If the app is installed for offline use, you can reopen it without a connection and choose Approved library. Use **Remove offline copy** on a shared device, then leave the section to release any session copy. Revoking the token prevents new retrievals but cannot revoke downloaded or exported audio. Browser storage can be cleared or evicted. Keep the master recordings and approved ZIP on the publishing computer.

## Phase 7 · Review in Data Studio

Open https://bhaashik.github.io/LanguageLearningData/sounds.html and choose the latest ml-phonetics.zip. Review individual takes before approving them. Alternatively, export the approved ZIP from the standalone reviewer and open it in Studio. Studio can merge selected approvals with the private library after a separate confirmation. The generator never publishes automatically.

If the gateway rejects English, use node scripts/audio-run.mjs resume --malayalam-only --watch temporarily. Stop that worker before resuming without --malayalam-only in the same folder. The plan and request history are preserved.

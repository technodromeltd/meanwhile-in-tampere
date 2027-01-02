# Local feedback

Run `npm run dev -- --host 127.0.0.1` and open [feedback mode](http://127.0.0.1:5199/?feedback).
Add `&feedback` to an existing local game URL. The production build excludes this feature.

1. During play, press **F8** (on some Macs, **Fn + F8**). The game pauses on the next rendered frame.
2. Click the picture to circle a problem. Click again to move the circle or choose **Clear pin**. A short note helps explain movement or collision bugs.
3. Press **Enter** to save or **Esc** to discard. The game resumes. If saving fails, the report stays open for retry.

Each completed report is a timestamped folder in `.feedback/inbox/` with an annotated `screenshot.jpg` and `report.json`. Hidden folders are incomplete writes. Git ignores the queue. Automatic processing is opt-in and requires a separately installed maintainer worker. When enabled the worker sends the report, screenshot and relevant game files to Codex using the signed-in account.

## Automatic processing for maintainers

The macOS LaunchAgent watches the inbox. Each job starts from the latest remote main in a temporary clone. The coding task reproduces the issue, prepares the fix and gathers before and after pictures. A separate read-only Codex pass validates the staged changes. The worker admits game code, assets, tests and community details. It excludes workflow and tooling changes. Local reports and screenshots stay out of pull requests.

The worker runs the main branch scope checker, opens a pull request with the maintainer label and waits for GitHub checks including tests and build. It merges only a clean pull request at the validated commit with the expected base. The existing main workflow then builds and publishes the game. The worker leaves the running checkout untouched. A merged fix reaches a local game after the checkout is updated and the game reloaded.

- `.feedback/working/` holds the active task and its logs.
- `.feedback/done/` holds merged or already resolved reports. A merged report includes `merge.json` with its pull request and merge commit.
- `.feedback/blocked/` holds failures. The worker retries an inconclusive validation or changed base once before opening a PR. It never forces a merge or overrides a failed check.

The job checks for missed events every minute while logged in. Idle checks do not call Codex. The installed worker uses `tools/feedback-worker.mjs` and `tools/feedback-merge.mjs` copied together outside the checkout. To pause the installed job run `launchctl bootout gui/$(id -u)/io.tampere2027.feedback`. To resume run `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/io.tampere2027.feedback.plist`. Stopping a running job can interrupt it.

The JSON contains the note, player mode, player and camera positions in metres and latitude/longitude, and a local view link. Open the link on the same dev server to revisit the camera pose in drone mode. If the port has changed, replace the port. The link restores lighting and weather settings. Traffic, physics and indoor activity may differ. The image captures the 3D canvas and excludes HTML controls.

A pin includes normalized image coordinates from the top left and an estimated surface position when available. Trust the screenshot over the estimated target near glass, leaves or distant scenery. A missing hit leaves the target null.

Run `node tools/check-feedback.mjs` with the dev server running and Chrome installed to exercise capture, cancellation, retry, local storage and replay. Set `PORT` to override 5199.

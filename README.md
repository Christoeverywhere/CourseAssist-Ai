# Course Assist AI

Chrome Manifest V3 extension built with WXT, React and TypeScript for testing Coursera course flows.

## Features

- **Course Auto-Runner:** Start a user-controlled run on a Coursera course activity. It seeks a loaded lecture video near its end and lets playback reach the ended state, scrolls reading pages to the bottom, activates a visible completion control when Coursera exposes one, and follows visible Next controls across page navigation. Stop the run at any time.
- **Course Content:** Scan visible course activity links, group them by type and open an activity directly.
- **AI Quiz Helper:** Capture visible questions, request answer suggestions with your own API key, and select matching visible options. Quiz answers are not automatically submitted.

## Load in Chrome

1. Download and extract the extension ZIP from the latest successful GitHub Actions build.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `chrome-mv3` folder.
4. Open Coursera and click the CourseAssist AI toolbar icon to open the side panel.
5. Open a course activity, refresh the Coursera tab after installing/updating the extension, and click **Start course automation**.
6. Use **Stop automation** to stop the run.

## Known limitations

The runner depends on Coursera exposing a seekable HTML5 video, a recognizable reading page, and visible completion/Next controls or visible course-outline links. It can follow visible lecture/reading links when a Next control is unavailable, but cannot discover collapsed or unloaded course sections or guarantee completion of every item in a course. If a page does not expose a supported control, the runner pauses rather than claiming the activity was completed. Coursera may also require a learner interaction or additional time before it records progress. Quiz answers are selected by the AI helper but are not submitted automatically. AI answers can be incorrect; review them before submitting.

For local development run `npm install`, then `npm run typecheck`, `npm test` and `npm run build`.

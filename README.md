# Course Assist AI

Chrome Manifest V3 extension built with WXT, React and TypeScript for testing Coursera course flows.

## Features

- **Course Auto-Runner:** Start a user-controlled run to seek lectures to their final second, scroll reading pages to the bottom, activate a visible reading-completion control when available, and follow visible Next controls through subsequent activities. Stop the run at any time.
- **Course Content:** Scan visible course activity links, group them by type and open an activity directly.
- **AI Quiz Helper:** Capture visible questions, request answer suggestions with your own API key, and select matching visible options. Quiz answers are not automatically submitted.

## Load in Chrome

1. Download and extract the extension ZIP from the latest successful GitHub Actions build.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `chrome-mv3` folder.
4. Open Coursera and click the CourseAssist AI toolbar icon to open the side panel.
5. Open a course activity and click **Start course automation**. Use **Stop automation** to stop it.
6. For AI quiz help, open **AI quiz**, capture the visible questions, then ask AI for suggestions.

## Known limitations

The runner relies on Coursera exposing a seekable HTML5 video and visible Next/Continue or reading-completion controls. On reading pages it scrolls to the bottom, activates a recognizable completion control if present, then advances. It pauses if it cannot identify a next action. Quiz answers are selected by the AI helper but are not submitted automatically. AI answers can be incorrect; review them before submitting. Provider access and billing depend on your API account.

For local development run `npm install`, then `npm run typecheck`, `npm test` and `npm run build`.

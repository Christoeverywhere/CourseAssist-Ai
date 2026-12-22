# Course Assist AI

Chrome Manifest V3 extension built with WXT, React and TypeScript. It provides Coursera course inspection, video controls and AI quiz assistance.

## Features

- **Video Auto-Skip:** On the current lecture page, click **Jump to final second** to seek the primary visible HTML5 video to one second before its duration. If it is already playing, playback continues from there. This is a current-video action, not automatic whole-course navigation.
- **Playback speed:** Apply 1×, 1.5×, 2×, 2.5× or 3× to current and dynamically added videos on the page.
- **Course Content:** Scan visible course activity links, group them by type and open an activity with one click.
- **AI Quiz Helper:** Capture visible questions, request answer suggestions from a provider using your own API key, and select the matching visible options. The extension does not submit assessments.

## Load in Chrome

1. Download and extract the extension ZIP from the latest successful GitHub Actions build.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `chrome-mv3` folder.
4. Open a Coursera lecture and click the CourseAssist AI toolbar icon to open the side panel.
5. In **Video playback**, click **Jump to final second** to seek the current video. Use the speed buttons to change playback speed.

For local development run `npm install`, then `npm run dev`. Validate with `npm run typecheck`, `npm test`, and `npm run build`.

## Limitations

Video seeking depends on the player exposing a seekable HTML5 video element and a finite duration. Coursera may apply its own completion rules; seeking is not a guarantee that a lecture will be recorded as complete. The feature only targets the current page's primary visible video and does not automate an entire course. Quiz suggestions can be wrong; review them before submitting anything. AI provider access and billing depend on your provider account.

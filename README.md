# Course Assist AI

Chrome Manifest V3 extension for live course-page inspection, playback controls, and bring-your-own-key AI quiz assistance.

## Features

- Inspect learner-visible course headings, text, and caption references on Coursera.
- Set HTML5 video playback speed (1×, 1.5×, 2×, 2.5×, or 3×) on the current page.
- Capture visible quiz text and choices for AI-assisted answer suggestions.
- Configure an OpenAI API key and model in the side panel. The key is stored in local extension storage and is not synced by this extension.
- AI suggestions are displayed for the learner to review; the extension does not select or submit answers.

## Install the extension

1. Download the `course-assist-ai-extension` ZIP from the latest successful **Build extension** workflow run under the repository's GitHub Actions tab.
2. Extract the ZIP to a folder.
3. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
4. Select the extracted `chrome-mv3` folder.
5. Open a Coursera course page and click the Course Assist AI toolbar icon.

For local development:

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run zip
```

## AI setup

Open the extension side panel, enter your OpenAI API key and model (default: `gpt-4o-mini`), and save. API requests go directly from the extension to the OpenAI API. Usage is billed to the API account associated with the key.

## Security and behaviour limits

Live Coursera integration is read-only with respect to learner records. Playback speed changes affect the local video element only. The extension does not seek videos to the end, forge completion, alter grades or account status, bypass access controls, or submit quiz answers. The user remains responsible for reviewing and submitting any assessment response.

Page content is untrusted input and is sent to the configured AI provider only when the user explicitly requests a suggestion. Do not paste sensitive personal information into the prompt.

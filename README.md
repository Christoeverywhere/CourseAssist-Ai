# Course Assist AI

Chrome Manifest V3 extension built with WXT, React and strict TypeScript. It provides course-aware inspection, learner-controlled video playback, visible quiz extraction and bring-your-own-key AI assistance.

## Current capabilities

- Detect the current Coursera page type (course, lecture, quiz, reading, assignment, discussion or lab) from its URL.
- Inspect visible headings and text, caption-track references, and course activity links present on the current page.
- Group detected activities by type and navigate to an activity when the learner chooses **Open**.
- Apply 1×, 1.5×, 2×, 2.5× or 3× playback speed to HTML5 videos on the current page, including video elements added later by the page.
- Capture visible quiz question groups and labelled choices, with a text editor for correcting extraction.
- Request concise, answer-only suggestions using a user-selected AI provider, model ID and locally stored API key.
- Automatically select the AI-chosen visible radio/checkbox option after the learner requests an AI suggestion. Answers are returned as option letters tied to each extracted question, so selection is scoped to that question. The extension never submits an assessment.
- Keep the extension UI in a Chrome side panel.

## Install the extension

1. Download the `course-assist-ai-extension` ZIP from the latest successful **Build extension** workflow run in the repository's GitHub Actions tab.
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

Open the side panel's **Settings** tab and choose a provider: OpenAI, Google Gemini, Anthropic Claude, OpenRouter, Groq, Mistral, DeepSeek, xAI, Together AI, Cerebras or Fireworks AI. Enter an API key issued by that provider, then enter a model ID. Use **Load available models** where the provider exposes a models endpoint, or type any model ID supported by your account. The model field is intentionally editable; model availability, naming, access and billing are controlled by each provider. Gemini and Anthropic use their native APIs; the other listed providers use OpenAI-compatible chat-completions endpoints. Requests go directly from the extension to the selected provider. The extension does not send page content until you explicitly request AI assistance. API keys are stored in local extension storage and must never be committed to the repository.

## Project structure

- `src/course/course-detector.ts`: course page and activity-link detection.
- `src/quiz/extract-visible-quiz.ts`: visible question and choice extraction.
- `src/ai/openai.ts`: bounded, timed OpenAI request adapter.
- `entrypoints/content.ts`: read-only page inspection and local video playback controls.
- `entrypoints/sidepanel/main.tsx`: course dashboard, navigation, quiz assistance and settings.

## Security and behaviour limits

Live Coursera integration is read-only with respect to learner records. Playback speed changes affect the local video element only. The extension does not seek videos to the end, forge completion, alter grades or account status, bypass access controls, call private progress APIs, or submit quiz answers. After the learner requests AI assistance, the extension selects the matching visible choices automatically. It does not submit the assessment. The learner remains responsible for reviewing and submitting any assessment response.

Page content is untrusted input. The extension does not execute page-provided code or treat page text as instructions. Do not paste sensitive personal information into AI prompts. API credentials are stored in local extension storage and must never be committed to the repository.

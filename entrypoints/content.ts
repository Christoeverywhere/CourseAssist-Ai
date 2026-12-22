import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz, markVisibleQuizAnswers, type QuizChoiceSelection } from "../src/quiz/extract-visible-quiz";

const AUTO_RUN_KEY = "courseAssistAutoRun";
let activityInProgress = false;
let lastUrl = window.location.href;

function visibleControls(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("a[href], button, [role='button']"))
    .filter((element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" &&
        rect.width > 0 && rect.height > 0 && !element.hasAttribute("disabled") &&
        element.getAttribute("aria-disabled") !== "true";
    });
}

function controlLabel(element: HTMLElement): string {
  return (element.innerText || element.getAttribute("aria-label") || element.getAttribute("title") || "")
    .replace(/\s+/g, " ").trim();
}

function findControl(pattern: RegExp): HTMLElement | null {
  return visibleControls().find((element) => pattern.test(controlLabel(element))) ?? null;
}

function findNextControl(): HTMLElement | null {
  return findControl(/^(next|continue|next lesson|next item|go to next|continue to next|next activity)$/i);
}

function findCompletionControl(): HTMLElement | null {
  return findControl(/^(mark as complete|mark complete|complete reading|complete lesson|mark lesson complete|done|finish reading|complete)$/i);
}

function findNextCourseMaterial(): HTMLElement | null {
  const snapshot = detectCourseSnapshot(document, window.location.href);
  const supported = snapshot.activities.filter((activity) => activity.kind === "lecture" || activity.kind === "reading");
  if (!supported.length) return null;
  const currentIndex = supported.findIndex((activity) => {
    try {
      return new URL(activity.url).pathname === window.location.pathname;
    } catch {
      return false;
    }
  });
  const next = supported[currentIndex >= 0 ? currentIndex + 1 : 0];
  if (!next) return null;
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("main a[href]"))
    .find((anchor) => {
      try {
        return new URL(anchor.href, window.location.href).href === next.url;
      } catch {
        return false;
      }
    }) ?? null;
}

function isReadingActivity(): boolean {
  const path = /\/(?:reading|article)(?:\/|$)/i.test(window.location.pathname);
  const heading = /reading|article/i.test(document.querySelector("main h1, main h2")?.textContent ?? "");
  return path || heading;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isAutoRunEnabled(): Promise<boolean> {
  const saved = await browser.storage.local.get(AUTO_RUN_KEY);
  return saved[AUTO_RUN_KEY] === true;
}

async function clickNextWhenReady(): Promise<boolean> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    if (!(await isAutoRunEnabled())) return false;
    const next = findNextControl();
    if (next) {
      next.click();
      return true;
    }
    await wait(500);
  }
  return false;
}

async function completeReading(): Promise<{ success: boolean; message: string }> {
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  await wait(1200);

  const complete = findCompletionControl();
  if (complete) {
    complete.click();
    await wait(700);
  }

  const advanced = await clickNextWhenReady();
  return advanced
    ? { success: true, message: "Reading marked complete (where Coursera exposed a completion control); moving to the next activity." }
    : { success: false, message: complete
      ? "Reading completion was activated, but Coursera did not expose a Next control. Automation paused."
      : "Reached the bottom of the reading, but no completion or Next control was found. Automation paused." };
}

async function completeVideo(video: HTMLVideoElement): Promise<{ success: boolean; message: string }> {
  if (!Number.isFinite(video.duration) || video.duration <= 1) {
    return { success: false, message: "The video is still loading its duration. Wait for it to load, then start automation again." };
  }

  try {
    // Leave a short tail for Coursera's player to process the end-of-video event.
    video.currentTime = Math.max(0, video.duration - 1.25);
    await video.play();
  } catch {
    return { success: false, message: "Coursera did not allow the video to seek or play. Check that the video is loaded and press Play once." };
  }

  const ended = await new Promise<boolean>((resolve) => {
    const timeout = window.setTimeout(() => resolve(false), 15000);
    video.addEventListener("ended", () => {
      window.clearTimeout(timeout);
      resolve(true);
    }, { once: true });
  });
  if (!ended) return { success: false, message: "The video did not reach its ended state. Automation paused rather than claiming completion." };

  await wait(700);
  const complete = findCompletionControl();
  if (complete) {
    complete.click();
    await wait(700);
  }

  const advanced = await clickNextWhenReady();
  return advanced
    ? { success: true, message: "Video reached its end and the next activity was opened." }
    : { success: false, message: "Video ended, but Coursera did not expose a Next control. Automation paused." };
}

async function automateCurrentActivity(): Promise<{ success: boolean; message: string }> {
  if (activityInProgress) return { success: true, message: "This activity is already being processed." };
  activityInProgress = true;
  try {
    const video = Array.from(document.querySelectorAll("video"))
      .filter((candidate) => candidate.isConnected && Number.isFinite(candidate.duration) && candidate.duration > 1)
      .sort((a, b) => {
        const ar = a.getBoundingClientRect();
        const br = b.getBoundingClientRect();
        return br.width * br.height - ar.width * ar.height;
      })[0];

    if (video) return await completeVideo(video);
    if (isReadingActivity()) return await completeReading();

    const next = findNextControl();
    if (next) {
      next.click();
      return { success: true, message: "Advanced to the next visible course activity." };
    }
    return { success: false, message: "No supported video, reading completion, or Next control was found on this page." };
  } finally {
    activityInProgress = false;
  }
}

async function startOrContinueRun(): Promise<{ success: boolean; message: string }> {
  await browser.storage.local.set({ [AUTO_RUN_KEY]: true });
  return automateCurrentActivity();
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    browser.runtime.onMessage.addListener(async (message) => {
      if (message?.type === "COURSE_ASSIST_GET_COURSE_SNAPSHOT" || message?.type === "COURSE_ASSIST_EXTRACT_PAGE") {
        return detectCourseSnapshot(document, window.location.href);
      }

      if (message?.type === "COURSE_ASSIST_JUMP_VIDEO_TO_END") {
        const video = Array.from(document.querySelectorAll("video"))
          .filter((candidate) => candidate.isConnected && Number.isFinite(candidate.duration) && candidate.duration > 1)
          .sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height -
            a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
        if (!video) return { success: false, error: "No ready video was found. Load the lecture video and try again." };
        try {
          video.currentTime = Math.max(0, video.duration - 1.25);
          await video.play();
          return { success: true, currentTime: video.currentTime, duration: video.duration, targetTime: video.currentTime };
        } catch {
          return { success: false, error: "The video player did not allow seeking or playback." };
        }
      }

      if (message?.type === "COURSE_ASSIST_START_AUTO_RUN") return startOrContinueRun();
      if (message?.type === "COURSE_ASSIST_STOP_AUTO_RUN") {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
        return { success: true, message: "Course automation stopped." };
      }

      if (message?.type === "COURSE_ASSIST_CAPTURE_QUIZ" || message?.type === "COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ") {
        return extractVisibleQuiz(document);
      }

      if (message?.type === "COURSE_ASSIST_SELECT_QUIZ_ANSWERS") {
        const selections = Array.isArray(message.selections)
          ? message.selections.filter((item: unknown): item is QuizChoiceSelection =>
              Boolean(item) && typeof item === "object" &&
              Number.isInteger((item as QuizChoiceSelection).questionIndex) &&
              Number.isInteger((item as QuizChoiceSelection).optionIndex) &&
              (item as QuizChoiceSelection).questionIndex >= 0 &&
              (item as QuizChoiceSelection).optionIndex >= 0,
            ).slice(0, 30)
          : [];
        return markVisibleQuizAnswers(document, selections);
      }
      return undefined;
    });

    // Coursera frequently changes activities without a full page reload.
    // Watch the URL and restart the runner after each SPA navigation.
    window.setInterval(() => {
      if (window.location.href === lastUrl) return;
      lastUrl = window.location.href;
      void isAutoRunEnabled().then(async (enabled) => {
        if (!enabled) return;
        await wait(1400);
        const result = await automateCurrentActivity();
        if (!result.success) await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      });
    }, 700);

    void isAutoRunEnabled().then(async (enabled) => {
      if (!enabled) return;
      await wait(1400);
      const result = await automateCurrentActivity();
      if (!result.success) await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
    });
  },
});

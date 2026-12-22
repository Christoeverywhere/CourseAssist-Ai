import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz, markVisibleQuizAnswers, type QuizChoiceSelection } from "../src/quiz/extract-visible-quiz";

const AUTO_RUN_KEY = "courseAssistAutoRun";

function visibleControls(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(
    "button, [role='button'], input[type='button'], input[type='submit'], a[href]",
  )).filter((element) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" &&
      rect.width > 0 && rect.height > 0 &&
      !element.hasAttribute("disabled") &&
      element.getAttribute("aria-disabled") !== "true";
  });
}

function controlLabel(element: HTMLElement): string {
  const inputValue = element instanceof HTMLInputElement ? element.value : "";
  return (element.innerText || element.textContent || element.getAttribute("aria-label") ||
    element.getAttribute("title") || inputValue).replace(/\s+/g, " ").trim();
}

function findNextControl(): HTMLElement | null {
  const exact = /^(next|continue|next lesson|next item|next activity|go to next|continue to next)$/i;
  return visibleControls().find((element) => exact.test(controlLabel(element))) ?? null;
}

function findReadingCompletionControl(): HTMLElement | null {
  const complete = /mark\s+as\s+completed?|complete\s+reading|mark\s+complete|finish\s+reading/i;
  return visibleControls().find((element) => complete.test(controlLabel(element))) ?? null;
}

function isReadingActivity(): boolean {
  return Boolean(findReadingCompletionControl()) ||
    /\/(?:reading|article|supplement)(?:\/|$)/i.test(window.location.pathname) ||
    /reading|article|supplement/i.test(document.querySelector("main h1, main h2")?.textContent ?? "");
}

async function prepareReadingActivity(): Promise<void> {
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  await new Promise((resolve) => setTimeout(resolve, 350));
}

function findNextCourseActivity(): HTMLElement | null {
  const snapshot = detectCourseSnapshot(document, window.location.href);
  const currentPath = new URL(window.location.href).pathname;
  const supported = snapshot.activities.filter((item) => item.kind === "lecture" || item.kind === "reading");
  const currentIndex = supported.findIndex((item) => new URL(item.url).pathname === currentPath);
  const nextItems = currentIndex >= 0 ? supported.slice(currentIndex + 1) : supported;
  for (const item of nextItems) {
    const link = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
      .find((anchor) => {
        try { return new URL(anchor.href, window.location.href).href === item.url &&
          anchor.getBoundingClientRect().width > 0 && anchor.getBoundingClientRect().height > 0; }
        catch { return false; }
      });
    if (link) return link;
  }
  return null;
}

function nextControlOrOutline(): HTMLElement | null {
  return findNextControl() ?? findNextCourseActivity();
}

let automationBusy = false;
let lastHandledUrl = "";

async function automateCurrentActivity(ctx: { addEventListener: (target: EventTarget, type: string, listener: EventListener, options?: AddEventListenerOptions | boolean) => void; isValid: boolean }): Promise<{ success: boolean; message: string }> {
  if (automationBusy) return { success: true, message: "Automation is already processing this activity." };
  automationBusy = true;
  try {
    // Prefer Coursera's own completion action whenever it is visible.
    const readingComplete = findReadingCompletionControl();
    if (readingComplete) {
      readingComplete.click();
      await new Promise((resolve) => setTimeout(resolve, 450));
      const nextAfterComplete = nextControlOrOutline();
      if (nextAfterComplete) nextAfterComplete.click();
      return { success: true, message: "Clicked Coursera's visible reading completion control." };
    }

    const videos = Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio"))
      .filter((video) => video.isConnected && Number.isFinite(video.duration) && video.duration > 1);
    const video = videos
      .map((candidate) => ({ candidate, area: candidate.getBoundingClientRect().width * candidate.getBoundingClientRect().height }))
      .sort((a, b) => b.area - a.area)[0]?.candidate;

    if (video) {
      if (video.ended) {
        const next = nextControlOrOutline();
        if (next) { next.click(); return { success: true, message: "Video is complete. Opening the next visible course activity." }; }
      }
      try {
        video.currentTime = Math.max(0, video.duration - 0.75);
        if (video.paused) await video.play();
      } catch {
        return { success: false, message: "Coursera blocked video playback or seeking. Press Play once, then start automation again." };
      }
      ctx.addEventListener(video, "ended", () => {
        void browser.storage.local.get(AUTO_RUN_KEY).then(async (saved) => {
          if (!ctx.isValid || saved[AUTO_RUN_KEY] !== true) return;
          const next = nextControlOrOutline();
          if (next) next.click();
          else await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
        }).catch(() => {
          // Ignore callbacks left pending during extension reload.
        });
      }, { once: true });
      return { success: true, message: "Media fast-forwarded to its final second. Waiting for its ended event before advancing." };
    }

    if (isReadingActivity()) {
      await prepareReadingActivity();
      const complete = findReadingCompletionControl();
      if (complete) {
        complete.click();
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
    }

    const next = nextControlOrOutline();
    if (next) {
      next.click();
      return { success: true, message: isReadingActivity()
        ? "Reading content reached the bottom; its visible completion control was clicked when available, then the next activity was opened."
        : "Opened the next visible lecture or reading from the course outline." };
    }
    return { success: false, message: "No supported next lecture or reading link was visible. Expand the course outline and try again." };
  } finally {
    automationBusy = false;
  }
}

function startNavigationWatcher(ctx: { setInterval: (callback: () => void, delay: number) => unknown; setTimeout: (callback: () => void, delay: number) => unknown; isValid: boolean }): void {
  // WXT clears lifecycle-bound timers when Chrome invalidates/reloads the extension.
  ctx.setInterval(() => {
    void (async () => {
      try {
        const saved = await browser.storage.local.get(AUTO_RUN_KEY);
        if (!ctx.isValid || saved[AUTO_RUN_KEY] !== true || automationBusy) return;
        const currentUrl = window.location.href;
        if (currentUrl === lastHandledUrl) return;
        lastHandledUrl = currentUrl;
        await new Promise<void>((resolve) => ctx.setTimeout(resolve, 1300));
        if (!ctx.isValid || (await browser.storage.local.get(AUTO_RUN_KEY))[AUTO_RUN_KEY] !== true) return;
        const result = await automateCurrentActivity(ctx);
        if (!result.success && ctx.isValid) await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      } catch {
        // A pending callback can race with an extension reload. The new script owns future work.
      }
    })();
  }, 800);
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    startNavigationWatcher();
    browser.runtime.onMessage.addListener(async (message) => {
      if (message?.type === "COURSE_ASSIST_GET_COURSE_SNAPSHOT" ||
          message?.type === "COURSE_ASSIST_EXTRACT_PAGE") {
        return detectCourseSnapshot(document, window.location.href);
      }

      if (message?.type === "COURSE_ASSIST_JUMP_VIDEO_TO_END") {
        const videos = Array.from(document.querySelectorAll("video"))
          .filter((candidate) => candidate.isConnected && Number.isFinite(candidate.duration) && candidate.duration > 1);
        if (!videos.length) return { success: false, error: "No ready video was found. Load the lecture video and try again." };
        const video = videos
          .map((candidate) => ({ candidate, area: candidate.getBoundingClientRect().width * candidate.getBoundingClientRect().height }))
          .sort((a, b) => b.area - a.area)[0].candidate;
        const targetTime = Math.max(0, video.duration - 1);
        try {
          video.currentTime = targetTime;
          return { success: true, currentTime: video.currentTime, duration: video.duration, targetTime };
        } catch {
          return { success: false, error: "The video player did not allow seeking. Try again after playback has loaded." };
        }
      }

      if (message?.type === "COURSE_ASSIST_START_AUTO_RUN") {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: true });
        lastHandledUrl = window.location.href;
        return automateCurrentActivity(ctx);
      }

      if (message?.type === "COURSE_ASSIST_STOP_AUTO_RUN") {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
        return { success: true, message: "Course automation stopped." };
      }

      if (message?.type === "COURSE_ASSIST_CAPTURE_QUIZ" ||
          message?.type === "COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ") {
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

    void browser.storage.local.get(AUTO_RUN_KEY).then(async (saved) => {
      if (saved[AUTO_RUN_KEY] !== true) return;
      // Let the current Coursera activity finish rendering before locating its controls.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      lastHandledUrl = window.location.href;
      const result = await automateCurrentActivity(ctx);
      if (!result.success) {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      }
    });
  },
});

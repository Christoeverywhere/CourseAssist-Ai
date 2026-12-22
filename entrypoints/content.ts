import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz, markVisibleQuizAnswers, type QuizChoiceSelection } from "../src/quiz/extract-visible-quiz";

const AUTO_RUN_KEY = "courseAssistAutoRun";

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
  return (element.innerText || element.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
}

function findNextControl(): HTMLElement | null {
  const exact = /^(next|continue|next lesson|next item|go to next|continue to next)$/i;
  return visibleControls().find((element) => exact.test(controlLabel(element))) ?? null;
}

function findReadingCompletionControl(): HTMLElement | null {
  const complete = /^(mark as complete|complete reading|mark complete|done|finish reading|complete)$/i;
  return visibleControls().find((element) => complete.test(controlLabel(element))) ?? null;
}

function isReadingActivity(): boolean {
  return /\\/(?:reading|article)(?:\\/|$)/i.test(window.location.pathname) ||
    /reading|article/i.test(document.querySelector("main h1, main h2")?.textContent ?? "");
}

async function prepareReadingActivity(): Promise<void> {
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  await new Promise((resolve) => setTimeout(resolve, 900));
}

async function automateCurrentActivity(): Promise<{ success: boolean; message: string }> {
  const videos = Array.from(document.querySelectorAll("video"))
    .filter((video) => video.isConnected && Number.isFinite(video.duration) && video.duration > 1);
  const video = videos
    .map((candidate) => ({ candidate, area: candidate.getBoundingClientRect().width * candidate.getBoundingClientRect().height }))
    .sort((a, b) => b.area - a.area)[0]?.candidate;

  if (video) {
    const next = findNextControl();
    if (!next) return { success: false, message: "Video found, but no visible Next control was detected. Automation is paused on this activity." };

    try {
      video.currentTime = Math.max(0, video.duration - 1);
      if (video.paused) await video.play();
    } catch {
      return { success: false, message: "The video could not be started or seeked. Automation is paused." };
    }

    video.addEventListener("ended", () => {
      void browser.storage.local.get(AUTO_RUN_KEY).then((saved) => {
        if (saved[AUTO_RUN_KEY] === true && next.isConnected) next.click();
      });
    }, { once: true });
    return { success: true, message: "Skipped to the final second. The next activity will open when the video ends." };
  }

  if (isReadingActivity()) {
    await prepareReadingActivity();
    const complete = findReadingCompletionControl();
    if (complete) {
      complete.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const next = findNextControl();
  if (next) {
    next.click();
    return { success: true, message: isReadingActivity()
      ? "Reading page scrolled to the end and its visible completion/Next control was activated."
      : "Advanced using the visible Next control." };
  }

  return { success: false, message: "No video or visible Next control was detected. Automation is paused on this activity." };
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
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
        return automateCurrentActivity();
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
      // Let the new Coursera activity finish rendering before locating its controls.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const result = await automateCurrentActivity();
      if (!result.success) {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      }
    });
  },
});

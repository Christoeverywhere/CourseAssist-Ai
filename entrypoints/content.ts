import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz, markVisibleQuizAnswers, type QuizChoiceSelection } from "../src/quiz/extract-visible-quiz";

const AUTO_RUN_KEY = "courseAssistAutoRun";
const RUN_QUEUE_KEY = "courseAssistRunQueue";
const RUN_INDEX_KEY = "courseAssistRunIndex";
const RUN_STATUS_KEY = "courseAssistRunStatus";
const RUN_HANDLED_KEY = "courseAssistRunHandledUrl";

type ContentScriptContext = {
  setInterval: (callback: () => void, delay: number) => unknown;
  setTimeout: (callback: () => void, delay: number) => unknown;
  isValid: boolean;
};

type RunActivity = { title: string; url: string; kind: string };

function wait(ctx: ContentScriptContext, ms: number): Promise<void> {
  return new Promise((resolve) => ctx.setTimeout(resolve, ms));
}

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

function findReadingCompletionControl(): HTMLElement | null {
  const complete = /(?:mark\s+(?:this\s+)?(?:reading\s+)?as\s+complete(?:d)?|complete\s+reading|mark\s+complete|finish\s+reading|i'?ve\s+finished\s+reading)/i;
  return visibleControls().find((element) => complete.test(controlLabel(element))) ?? null;
}

function findNextControl(): HTMLElement | null {
  const exact = /^(next|continue|next lesson|next item|next activity|go to next|continue to next|next video|next reading)$/i;
  return visibleControls().find((element) => exact.test(controlLabel(element))) ?? null;
}

function buildRunQueue(): RunActivity[] {
  const snapshot = detectCourseSnapshot(document, window.location.href);
  const seen = new Set<string>();
  const queue: RunActivity[] = [];
  for (const item of snapshot.activities) {
    if (item.kind === "other" || seen.has(item.url)) continue;
    seen.add(item.url);
    queue.push({ title: item.title, url: item.url, kind: item.kind });
  }
  return queue;
}

function currentPageKind(): string {
  const snapshot = detectCourseSnapshot(document, window.location.href);
  if (snapshot.pageKind !== "course" && snapshot.pageKind !== "unknown") return snapshot.pageKind;
  const heading = document.querySelector("main h1, main h2, h1, h2")?.textContent ?? "";
  const path = window.location.pathname;
  if (findReadingCompletionControl() || /reading|article|supplement|resource/i.test(heading) ||
      /reading|article|supplement/i.test(path)) return "reading";
  if (document.querySelector("video")) return "lecture";
  if (/quiz|assessment|exam/i.test(heading + " " + path)) return "quiz";
  return "other";
}

function findMedia(): HTMLMediaElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio"))
    .filter((media) => media.isConnected && Number.isFinite(media.duration) && media.duration > 1);
  return candidates
    .map((candidate) => ({
      candidate,
      area: candidate.getBoundingClientRect().width * candidate.getBoundingClientRect().height,
      video: candidate instanceof HTMLVideoElement ? 1 : 0,
    }))
    .sort((a, b) => b.video - a.video || b.area - a.area)[0]?.candidate ?? null;
}

async function saveRunStatus(message: string, completed?: number, total?: number): Promise<void> {
  await browser.storage.local.set({
    [RUN_STATUS_KEY]: { message, completed, total, updatedAt: Date.now() },
  });
}

async function advanceQueue(ctx: ContentScriptContext): Promise<{ success: boolean; message: string }> {
  if (!ctx.isValid) return { success: false, message: "Extension context was reloaded." };
  const saved = await browser.storage.local.get([RUN_QUEUE_KEY, RUN_INDEX_KEY, AUTO_RUN_KEY, RUN_HANDLED_KEY]);
  if (saved[AUTO_RUN_KEY] !== true) return { success: false, message: "Automation stopped." };
  const queue = Array.isArray(saved[RUN_QUEUE_KEY]) ? saved[RUN_QUEUE_KEY] as RunActivity[] : [];
  const nextIndex = Number(saved[RUN_INDEX_KEY] ?? 0) + 1;
  if (nextIndex >= queue.length) {
    // The outline may expose only the currently selected lesson. Fall back to
    // Coursera's own Next control instead of stopping after that one item.
    const nextControl = findNextControl();
    if (nextControl) {
      await browser.storage.local.set({ [RUN_INDEX_KEY]: nextIndex, [RUN_HANDLED_KEY]: "" });
      await saveRunStatus("Course outline queue ended; following Coursera's Next control…", queue.length, queue.length);
      nextControl.click();
      return { success: true, message: "Following Coursera's Next control to continue the course." };
    }
    await browser.storage.local.set({ [AUTO_RUN_KEY]: false, [RUN_INDEX_KEY]: nextIndex });
    await saveRunStatus("No further activity was found in the outline or Next controls.", queue.length, queue.length);
    return { success: false, message: "No next activity was available. Automation stopped at the end of the detected course content." };
  }
  const next = queue[nextIndex];
  await browser.storage.local.set({ [RUN_INDEX_KEY]: nextIndex });
  await saveRunStatus(`Opening ${next.title} (${nextIndex + 1}/${queue.length})…`, nextIndex, queue.length);
  const link = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]")).find((anchor) => {
    try { return new URL(anchor.href, window.location.href).href === next.url; }
    catch { return false; }
  });
  if (link) link.click();
  else window.location.assign(next.url);
  return { success: true, message: `Moving to ${next.title}.` };
}

let automationBusy = false;

async function automateCurrentActivity(ctx: ContentScriptContext): Promise<{ success: boolean; message: string }> {
  if (automationBusy) return { success: true, message: "Automation is already processing this activity." };
  automationBusy = true;
  try {
    const saved = await browser.storage.local.get([RUN_QUEUE_KEY, RUN_INDEX_KEY, AUTO_RUN_KEY, RUN_HANDLED_KEY]);
    if (saved[AUTO_RUN_KEY] !== true) return { success: false, message: "Automation is stopped." };
    const queue = Array.isArray(saved[RUN_QUEUE_KEY]) ? saved[RUN_QUEUE_KEY] as RunActivity[] : [];
    let index = Number(saved[RUN_INDEX_KEY] ?? 0);
    if (!queue.length) {
      await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      return { success: false, message: "No course activities were found. Open the course outline, expand its modules, and start again." };
    }
    const currentUrl = new URL(window.location.href);
    const currentIndex = queue.findIndex((item) => {
      const target = new URL(item.url);
      return target.origin === currentUrl.origin && target.pathname === currentUrl.pathname;
    });
    if (currentIndex >= 0 && currentIndex !== index) {
      index = currentIndex;
      await browser.storage.local.set({ [RUN_INDEX_KEY]: index });
    } else if (currentIndex < 0) {
      const first = queue[index];
      // Only redirect on the initial course page before any activity has been
      // handled. Later pages can be reached through Coursera's own Next button.
      if (first && index === 0 && !saved[RUN_HANDLED_KEY]) {
        await saveRunStatus(`Opening ${first.title} (1/${queue.length})…`, 0, queue.length);
        window.location.assign(first.url);
        return { success: true, message: `Opening ${first.title}.` };
      }
    }

    const activity = queue[index];
    if (saved[RUN_HANDLED_KEY] === window.location.href) {
      return { success: true, message: "This activity is already being handled." };
    }
    await browser.storage.local.set({ [RUN_HANDLED_KEY]: window.location.href });
    const kind = currentIndex >= 0 ? queue[index].kind : currentPageKind();
    const activityTitle = currentIndex >= 0 ? queue[index].title : (document.title || "current activity");
    await saveRunStatus(`Processing ${activityTitle} (${Math.min(index + 1, queue.length)}/${queue.length}) — ${kind}…`, index, queue.length);

    // Reading pages can contain an audio player; handle the reading first.
    if (kind === "reading" || findReadingCompletionControl()) {
      const main = document.querySelector<HTMLElement>("main") ?? document.body;
      main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await wait(ctx, 900);
      if (!ctx.isValid) return { success: false, message: "Extension context was reloaded." };
      const completion = findReadingCompletionControl();
      if (completion) {
        completion.click();
        await wait(ctx, 900);
        if (!ctx.isValid) return { success: false, message: "Extension context was reloaded." };
        return advanceQueue(ctx);
      }
      await saveRunStatus(`Reading page reached the bottom, but no Coursera completion control was found: ${activity?.title ?? document.title}. Paused so this item is not falsely marked complete.`, index, queue.length);
      await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      return { success: false, message: "Reading reached the bottom, but its completion control was not found. Automation paused on this reading." };
    }

    if (kind === "lecture" || kind === "other") {
      const media = findMedia();
      if (media) {
        const onEnded = () => {
          void browser.storage.local.get(AUTO_RUN_KEY).then(async (state) => {
            if (!ctx.isValid || state[AUTO_RUN_KEY] !== true) return;
            await advanceQueue(ctx);
          }).catch(() => {});
        };
        media.addEventListener("ended", onEnded, { once: true });
        try {
          media.currentTime = Math.max(0, media.duration - 0.75);
          if (media.paused) await media.play();
        } catch {
          media.removeEventListener("ended", onEnded);
          await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
          return { success: false, message: "Coursera blocked seeking or playback. Start playback manually, then restart automation." };
        }
        await saveRunStatus(`Fast-forwarded ${activity?.title ?? "video"} to its final second. Waiting for playback to finish before advancing…`, index, queue.length);
        return { success: true, message: "Video moved to its final second. It will advance automatically when playback ends." };
      }
    }

    if (kind === "quiz" || kind === "assignment" || kind === "discussion" || kind === "lab") {
      // The requested course-run mode skips assessment-style activities. Never
      // answer or submit them; use Coursera navigation to move past them.
      const skipControl = findNextControl();
      if (skipControl) {
        await saveRunStatus(`Skipping ${kind}: ${activity?.title ?? document.title}. Moving to the next course activity…`, index, queue.length);
        skipControl.click();
        return { success: true, message: `Skipped ${kind} using Coursera's next control.` };
      }
      if (index + 1 < queue.length) {
        await saveRunStatus(`Skipping ${kind}: opening the next detected course activity…`, index, queue.length);
        return advanceQueue(ctx);
      }
      // If the current page is an assessment and Coursera has no explicit
      // Next button, try the course outline's next supported activity.
      const nextActivity = queue.slice(index + 1).find((item) =>
        item.kind === "lecture" || item.kind === "reading" || item.kind === "other"
      );
      if (nextActivity) {
        const nextPosition = queue.indexOf(nextActivity);
        await browser.storage.local.set({ [RUN_INDEX_KEY]: nextPosition });
        await saveRunStatus(`Skipping ${kind}; opening ${nextActivity.title}…`, nextPosition, queue.length);
        window.location.assign(nextActivity.url);
        return { success: true, message: `Skipped ${kind} and opened the next supported activity.` };
      }
      await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
      const message = `No next reading or video activity was found after ${kind}: ${activity?.title ?? document.title}. Automation stopped because Coursera exposed no next navigation target.`;
      await saveRunStatus(message, index, queue.length);
      return { success: false, message };
    }

    const next = findNextControl();
    if (next) {
      next.click();
      return { success: true, message: "Advanced using Coursera's visible Next control." };
    }
    await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
    return { success: false, message: `Could not identify how to complete ${activity?.title ?? "this activity"}. Automation paused instead of skipping it.` };
  } finally {
    automationBusy = false;
  }
}

async function startCourseRun(ctx: ContentScriptContext): Promise<{ success: boolean; message: string }> {
  const queue = buildRunQueue();
  if (!queue.length) {
    return { success: false, message: "No course outline activities detected. Open the course page and expand the modules so their lesson links are visible, then try again." };
  }
  const currentUrl = new URL(window.location.href);
  let index = queue.findIndex((item) => {
    const target = new URL(item.url);
    return target.origin === currentUrl.origin && target.pathname === currentUrl.pathname;
  });
  if (index < 0) index = 0;
  await browser.storage.local.set({
    [AUTO_RUN_KEY]: true,
    [RUN_QUEUE_KEY]: queue,
    [RUN_INDEX_KEY]: index,
    [RUN_HANDLED_KEY]: "",
  });
  await saveRunStatus(`Starting ${queue[index].title} (${index + 1}/${queue.length})…`, index, queue.length);
  return automateCurrentActivity(ctx);
}

function startNavigationWatcher(ctx: ContentScriptContext): void {
  ctx.setInterval(() => {
    void (async () => {
      try {
        const saved = await browser.storage.local.get(AUTO_RUN_KEY);
        if (!ctx.isValid || saved[AUTO_RUN_KEY] !== true || automationBusy) return;
        // The content script is recreated on full navigation; this also covers Coursera SPA transitions.
        const state = await browser.storage.local.get([RUN_QUEUE_KEY, RUN_INDEX_KEY, RUN_HANDLED_KEY]);
        const queue = Array.isArray(state[RUN_QUEUE_KEY]) ? state[RUN_QUEUE_KEY] as RunActivity[] : [];
        const index = Number(state[RUN_INDEX_KEY] ?? 0);
        const activity = queue[index];
        const here = new URL(window.location.href);
        const targetMatches = activity ? new URL(activity.url).pathname === here.pathname : false;
        // A page reached through Coursera's Next control may not have been in
        // the initial visible-link queue. Still process it instead of exiting.
        // Coursera may navigate to an activity that was not present in the
        // initial outline scan. Any new URL is eligible for classification;
        // the handled-URL guard prevents reprocessing the same page.
        if (state[RUN_HANDLED_KEY] !== window.location.href) {
          await automateCurrentActivity(ctx);
        }
      } catch {
        // Extension reloads can invalidate pending storage operations.
      }
    })();
  }, 1200);
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main(ctx) {
    startNavigationWatcher(ctx);
    browser.runtime.onMessage.addListener(async (message) => {
      if (message?.type === "COURSE_ASSIST_GET_COURSE_SNAPSHOT" ||
          message?.type === "COURSE_ASSIST_EXTRACT_PAGE") {
        return detectCourseSnapshot(document, window.location.href);
      }

      if (message?.type === "COURSE_ASSIST_JUMP_VIDEO_TO_END") {
        const videos = Array.from(document.querySelectorAll("video"))
          .filter((candidate) => candidate.isConnected && Number.isFinite(candidate.duration) && candidate.duration > 1);
        if (!videos.length) return { success: false, error: "No ready video was found. Load the lecture video and try again." };
        const video = videos.sort((a, b) =>
          b.getBoundingClientRect().width * b.getBoundingClientRect().height -
          a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
        const targetTime = Math.max(0, video.duration - 1);
        try {
          video.currentTime = targetTime;
          return { success: true, currentTime: video.currentTime, duration: video.duration, targetTime };
        } catch {
          return { success: false, error: "The video player did not allow seeking. Try again after playback has loaded." };
        }
      }

      if (message?.type === "COURSE_ASSIST_START_AUTO_RUN") return startCourseRun(ctx);

      if (message?.type === "COURSE_ASSIST_STOP_AUTO_RUN") {
        await browser.storage.local.set({ [AUTO_RUN_KEY]: false });
        await saveRunStatus("Course automation stopped.");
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
      await wait(ctx, 1400);
      if (!ctx.isValid) return;
      await automateCurrentActivity(ctx);
    }).catch(() => {});
  },
});

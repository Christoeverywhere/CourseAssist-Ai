import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz } from "../src/quiz/extract-visible-quiz";

const supportedRates = [1, 1.5, 2, 2.5, 3] as const;

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    let activePlaybackRate: number | null = null;
    let videoObserver: MutationObserver | null = null;

    const applyPlaybackRate = (root: ParentNode = document): number[] => {
      if (activePlaybackRate === null) return [];
      const videos = Array.from(root.querySelectorAll("video"));
      for (const video of videos) video.playbackRate = activePlaybackRate;
      return videos.map((video) => video.playbackRate);
    };

    const watchForVideos = () => {
      if (videoObserver || !document.documentElement) return;
      videoObserver = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of Array.from(record.addedNodes)) {
            if (node instanceof HTMLVideoElement && activePlaybackRate !== null) {
              node.playbackRate = activePlaybackRate;
            } else if (node instanceof HTMLElement && activePlaybackRate !== null) {
              applyPlaybackRate(node);
            }
          }
        }
      });
      videoObserver.observe(document.documentElement, { childList: true, subtree: true });
    };

    watchForVideos();

    browser.runtime.onMessage.addListener(async (message) => {
      if (message?.type === "COURSE_ASSIST_GET_COURSE_SNAPSHOT" ||
          message?.type === "COURSE_ASSIST_EXTRACT_PAGE") {
        return detectCourseSnapshot(document, window.location.href);
      }

      if (message?.type === "COURSE_ASSIST_SET_VIDEO_RATE") {
        const rate = Number(message.rate);
        if (!supportedRates.includes(rate as (typeof supportedRates)[number])) {
          return { count: 0, rates: [], error: "Unsupported playback rate." };
        }
        activePlaybackRate = rate;
        const rates = applyPlaybackRate();
        watchForVideos();
        return { count: rates.length, rates };
      }

      if (message?.type === "COURSE_ASSIST_CAPTURE_QUIZ" ||
          message?.type === "COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ") {
        return extractVisibleQuiz(document);
      }

      if (message?.type === "COURSE_ASSIST_SELECT_QUIZ_ANSWERS") {
        const answers = Array.isArray(message.answers)
          ? message.answers.filter((value: unknown): value is string => typeof value === "string").slice(0, 30)
          : [];
        const normalize = (value: string) => value.toLocaleLowerCase().replace(/[\\s\\p{P}]+/gu, " ").trim();
        let selected = 0;
        const unmatched: string[] = [];
        for (const answer of answers) {
          const wanted = normalize(answer);
          if (!wanted) continue;
          const labels = Array.from(document.querySelectorAll("label, [role='radio'], [role='checkbox']"));
          const match = labels.find((element) => {
            const actual = normalize((element as HTMLElement).innerText || element.textContent || "");
            return actual === wanted;
          });
          if (!match) {
            unmatched.push(answer);
            continue;
          }
          const input = match.matches("label")
            ? ((match as HTMLLabelElement).control ?? match.querySelector("input[type='radio'], input[type='checkbox']"))
            : null;
          if (input instanceof HTMLInputElement) {
            if (!input.checked) input.click();
          } else if (match.getAttribute("aria-checked") !== "true") {
            (match as HTMLElement).click();
          }
          selected += 1;
        }
        return { selected, unmatched };
      }

      return undefined;
    });
  },
});

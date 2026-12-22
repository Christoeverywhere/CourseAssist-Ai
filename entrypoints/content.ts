import { browser } from "wxt/browser";
import { detectCourseSnapshot } from "../src/course/course-detector";
import { extractVisibleQuiz, markVisibleQuizAnswers, type QuizChoiceSelection } from "../src/quiz/extract-visible-quiz";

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

      if (message?.type === "COURSE_ASSIST_JUMP_VIDEO_TO_END") {
        const videos = Array.from(document.querySelectorAll("video"))
          .filter((video) => video.isConnected && Number.isFinite(video.duration) && video.duration > 1);
        if (!videos.length) {
          return { success: false, error: "No ready video was found. Start loading the lecture video and try again." };
        }

        // Prefer the largest visible video, which is generally the primary lecture player.
        const video = videos
          .map((candidate) => ({ candidate, area: candidate.getBoundingClientRect().width * candidate.getBoundingClientRect().height }))
          .sort((a, b) => b.area - a.area)[0].candidate;
        const targetTime = Math.max(0, video.duration - 1);

        try {
          video.currentTime = targetTime;
          return {
            success: true,
            currentTime: video.currentTime,
            duration: video.duration,
            targetTime,
          };
        } catch {
          return { success: false, error: "The video player did not allow seeking. Try again after playback has loaded." };
        }
      }

      if (message?.type === "COURSE_ASSIST_CAPTURE_QUIZ" ||
          message?.type === "COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ") {
        return extractVisibleQuiz(document);
      }

      if (message?.type === "COURSE_ASSIST_SELECT_QUIZ_ANSWERS") {
        const selections = Array.isArray(message.selections)
          ? message.selections.filter((item: unknown): item is QuizChoiceSelection =>
              Boolean(item) &&
              typeof item === "object" &&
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
  },
});

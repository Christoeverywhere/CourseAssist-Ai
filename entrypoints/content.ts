import { browser } from "wxt/browser";
import { extractPageContent } from "../src/extraction/extract-page";

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type === "COURSE_ASSIST_EXTRACT_PAGE") {
        return extractPageContent(document, document.title, window.location.href);
      }

      if (message?.type === "COURSE_ASSIST_SET_VIDEO_RATE") {
        const rate = Number(message.rate);
        if (![1, 1.5, 2, 2.5, 3].includes(rate)) {
          return { count: 0, rates: [], error: "Unsupported playback rate." };
        }
        const videos = Array.from(document.querySelectorAll("video"));
        videos.forEach((video) => { video.playbackRate = rate; });
        return { count: videos.length, rates: videos.map((video) => video.playbackRate) };
      }

      if (message?.type === "COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ") {
        const candidates = Array.from(document.querySelectorAll(
          'fieldset, [role="radiogroup"], [role="group"], form',
        ));
        const chunks = candidates
          .map((element) => (element as HTMLElement).innerText?.trim() ?? "")
          .filter((value) => value.length > 20);
        const unique = [...new Set(chunks)].slice(0, 12);
        const text = unique.join("\n\n").slice(0, 12000);
        return { found: Boolean(text), text };
      }

      return undefined;
    });
  },
});

import { browser } from "wxt/browser";
import { extractPageContent } from "../src/extraction/extract-page";

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    // Read-only inspection. Never modify course progress or submit forms.
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type !== "COURSE_ASSIST_EXTRACT_PAGE") return undefined;

      return extractPageContent(document, document.title, window.location.href);
    });
  },
});

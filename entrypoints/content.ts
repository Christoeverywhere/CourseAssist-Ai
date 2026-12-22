import { extractPageContent } from "../src/extraction/extract-page";

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    // Read-only inspection. Never modify course progress or submit forms.
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== "COURSE_ASSIST_EXTRACT_PAGE") return;

      sendResponse(
        extractPageContent(document, document.title, window.location.href),
      );
    });
  },
});

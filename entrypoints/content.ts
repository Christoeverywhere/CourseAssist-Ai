export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_idle",
  main() {
    // Read-only inspection. Never modify course progress or submit forms.
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== "COURSE_ASSIST_EXTRACT_PAGE") return;
      const main = document.querySelector("main") ?? document.body;
      const text = (main.innerText || "").trim().slice(0, 60_000);
      const headings = [...main.querySelectorAll("h1,h2,h3")]
        .map((node) => node.textContent?.trim())
        .filter((value): value is string => Boolean(value));
      const captionTrackUrls = [...document.querySelectorAll("track[kind='captions'],track[kind='subtitles']")]
        .map((track) => (track as HTMLTrackElement).src)
        .filter(Boolean);
      sendResponse({
        title: document.title,
        url: location.href,
        headings,
        text,
        captionTrackUrls,
        extractedAt: new Date().toISOString()
      });
    });
  }
});

export type ExtractedPageContent = {
  title: string;
  url: string;
  headings: string[];
  text: string;
  captionTrackUrls: string[];
  extractedAt: string;
};

/**
 * Extract learner-visible page content without interacting with course state.
 * The caller supplies the document so this function can be tested independently.
 */
export function extractPageContent(
  doc: Document,
  title: string,
  url: string,
): ExtractedPageContent {
  const main = doc.querySelector<HTMLElement>("main") ?? doc.body;
  const text = (main.innerText || main.textContent || "").trim().slice(0, 60_000);

  const headings = Array.from(main.querySelectorAll("h1, h2, h3"))
    .map((node) => node.textContent?.trim() ?? "")
    .filter((heading) => heading.length > 0);

  const captionTrackUrls = Array.from(
    doc.querySelectorAll<HTMLTrackElement>(
      "track[kind='captions'], track[kind='subtitles']",
    ),
  )
    .map((track) => track.src)
    .filter((src) => src.length > 0);

  return {
    title,
    url,
    headings,
    text,
    captionTrackUrls,
    extractedAt: new Date().toISOString(),
  };
}

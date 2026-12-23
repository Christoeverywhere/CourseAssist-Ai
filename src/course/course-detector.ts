export type ActivityKind = "lecture" | "quiz" | "assignment" | "reading" | "discussion" | "lab" | "other";
export type CourseActivity = { title: string; url: string; kind: ActivityKind; current: boolean };
export type CourseSnapshot = {
  title: string;
  url: string;
  pageKind: ActivityKind | "course" | "unknown";
  activities: CourseActivity[];
  headings: string[];
  text: string;
  captionTrackUrls: string[];
  extractedAt: string;
};

const ACTIVITY_RULES: Array<{ kind: ActivityKind; pattern: RegExp }> = [
  { kind: "lecture", pattern: /\/(?:lecture|video|lesson)(?:\/|$)/i },
  { kind: "quiz", pattern: /\/(?:quiz|exam|assessment)(?:\/|$)/i },
  { kind: "assignment", pattern: /\/(?:assignment|peer-review)(?:\/|$)/i },
  { kind: "reading", pattern: /\/(?:reading|article|supplement|resource)(?:\/|$)/i },
  { kind: "discussion", pattern: /\/(?:discussion|forum)(?:\/|$)/i },
  { kind: "lab", pattern: /\/(?:ungradedLab|lab|plugin)(?:\/|$)/i },
];

export function visibleText(element: Element): string {
  const node = element as HTMLElement;
  return (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
}

export function classifyActivity(url: string, label = ""): ActivityKind {
  for (const rule of ACTIVITY_RULES) {
    if (rule.pattern.test(url)) return rule.kind;
  }

  // Coursera course-outline links often use opaque slugs, while the visible
  // row metadata says "Video", "Reading", "Practice Assignment", etc.
  const normalizedLabel = label.replace(/\s+/g, " ").trim();
  if (/\bvideo\b/i.test(normalizedLabel)) return "lecture";
  if (/\b(?:reading|article|supplement|resource)\b/i.test(normalizedLabel)) return "reading";
  if (/\b(?:quiz|exam|assessment)\b/i.test(normalizedLabel)) return "quiz";
  if (/\b(?:assignment|practice assignment)\b/i.test(normalizedLabel)) return "assignment";
  if (/\b(?:ungraded app item|lab|practice lab)\b/i.test(normalizedLabel)) return "lab";

  return "other";
}

export function detectPageKind(url: string): CourseSnapshot["pageKind"] {
  const kind = classifyActivity(url);
  if (kind !== "other") return kind;
  return /\/learn\/[^/]+(?:\/|$)/i.test(new URL(url).pathname) ? "course" : "unknown";
}

export function detectCourseSnapshot(doc: Document, url: string): CourseSnapshot {
  const main = doc.querySelector<HTMLElement>("main") ?? doc.body;
  const headings = Array.from(main.querySelectorAll("h1, h2, h3"))
    .map(visibleText)
    .filter(Boolean)
    .slice(0, 80);
  const activitiesByUrl = new Map<string, CourseActivity>();

  for (const anchor of Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
    const rawHref = anchor.getAttribute("href");
    if (!rawHref) continue;

    let resolvedUrl: URL;
    try {
      resolvedUrl = new URL(rawHref, url);
    } catch {
      continue;
    }
    if (resolvedUrl.origin !== "https://www.coursera.org") continue;

    const title = visibleText(anchor) || anchor.getAttribute("aria-label")?.trim() || "";
    if (!title) continue;
    const normalizedUrl = resolvedUrl.href;
    const kind = classifyActivity(normalizedUrl, title);
    if (kind === "other") continue;
    activitiesByUrl.set(normalizedUrl, {
      title: title.slice(0, 180),
      url: normalizedUrl,
      kind,
      current: normalizedUrl === url,
    });
  }

  const captionTrackUrls = Array.from(doc.querySelectorAll<HTMLTrackElement>(
    "track[kind='captions'], track[kind='subtitles']",
  )).map((track) => track.src).filter(Boolean);

  return {
    title: headings[0] || doc.title || "Coursera course",
    url,
    pageKind: detectPageKind(url),
    activities: Array.from(activitiesByUrl.values()).slice(0, 150),
    headings,
    text: visibleText(main).slice(0, 60_000),
    captionTrackUrls,
    extractedAt: new Date().toISOString(),
  };
}

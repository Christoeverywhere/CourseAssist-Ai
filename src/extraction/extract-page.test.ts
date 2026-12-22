import { describe, expect, it } from "vitest";
import { extractPageContent } from "./extract-page";

describe("extractPageContent", () => {
  it("extracts page title, URL, headings, readable text, and caption tracks", () => {
    document.body.innerHTML = `
      <main>
        <h1>Introduction</h1>
        <h2>What you will learn</h2>
        <p>This lesson introduces the topic.</p>
        <video>
          <track kind="captions" src="https://www.coursera.org/captions/lesson.vtt" />
        </video>
      </main>
    `;

    const result = extractPageContent(
      document,
      "Lesson 1",
      "https://www.coursera.org/learn/example/lecture/one",
    );

    expect(result.title).toBe("Lesson 1");
    expect(result.url).toContain("/lecture/one");
    expect(result.headings).toEqual(["Introduction", "What you will learn"]);
    expect(result.text).toContain("This lesson introduces the topic.");
    expect(result.captionTrackUrls).toEqual([
      "https://www.coursera.org/captions/lesson.vtt",
    ]);
    expect(Number.isNaN(Date.parse(result.extractedAt))).toBe(false);
  });

  it("falls back to the document body when main is absent", () => {
    document.body.innerHTML = "<h1>Standalone lesson</h1><p>Body content</p>";

    const result = extractPageContent(document, "Standalone", "https://example.test");

    expect(result.headings).toEqual(["Standalone lesson"]);
    expect(result.text).toContain("Body content");
    expect(result.captionTrackUrls).toEqual([]);
  });

  it("ignores empty headings and caps extracted text at 60000 characters", () => {
    document.body.innerHTML = `
      <main>
        <h2> </h2>
        <h2>Useful heading</h2>
        <p>${"x".repeat(61_000)}</p>
      </main>
    `;

    const result = extractPageContent(document, "Long lesson", "https://example.test");

    expect(result.headings).toEqual(["Useful heading"]);
    expect(result.text).toHaveLength(60_000);
  });
});

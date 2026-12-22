import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "./style.css";

type PageData = {
  title: string;
  url: string;
  headings: string[];
  text: string;
  captionTrackUrls: string[];
  extractedAt: string;
};

function isPageData(value: unknown): value is PageData {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return (
    typeof page.title === "string" &&
    typeof page.url === "string" &&
    Array.isArray(page.headings) &&
    typeof page.text === "string" &&
    Array.isArray(page.captionTrackUrls) &&
    typeof page.extractedAt === "string"
  );
}

function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [status, setStatus] = useState(
    "Open a Coursera lesson, then inspect its content.",
  );
  const [isLoading, setIsLoading] = useState(false);

  async function inspectPage() {
    setIsLoading(true);
    setPage(null);
    setStatus("Inspecting the active tab…");

    try {
      const [tab] = await browser.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });

      if (!tab?.id) {
        setStatus("No active tab found. Select a Coursera lesson and try again.");
        return;
      }

      if (!tab.url?.startsWith("https://www.coursera.org/")) {
        setStatus("This page is not on www.coursera.org.");
        return;
      }

      const result: unknown = await browser.tabs.sendMessage(tab.id, {
        type: "COURSE_ASSIST_EXTRACT_PAGE",
      });

      if (!isPageData(result)) {
        setStatus("The page returned an unexpected response. Reload it and retry.");
        return;
      }

      setPage(result);
      setStatus("Read-only extraction complete.");
    } catch {
      setStatus(
        "Could not reach the page content script. Reload the Coursera tab and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main>
      <header>
        <div className="mark" aria-hidden="true">CA</div>
        <div>
          <h1>Course Assist AI</h1>
          <p>Course intelligence and security research</p>
        </div>
      </header>

      <button type="button" onClick={inspectPage} disabled={isLoading}>
        {isLoading ? "Inspecting…" : "Inspect current course page"}
      </button>
      <p className="status" role="status" aria-live="polite">{status}</p>

      {page && (
        <section aria-label="Extracted course content">
          <h2>{page.title}</h2>
          <p className="url">{page.url}</p>

          <h3>Headings ({page.headings.length})</h3>
          {page.headings.length > 0 ? (
            <ul>{page.headings.map((heading, i) => <li key={i}>{heading}</li>)}</ul>
          ) : (
            <p>No headings found.</p>
          )}

          <h3>Extracted text</h3>
          <pre>{page.text || "No readable text found."}</pre>

          <h3>Caption tracks ({page.captionTrackUrls.length})</h3>
          <p>
            {page.captionTrackUrls.length > 0
              ? "Caption track references detected."
              : "No caption tracks detected in page markup."}
          </p>
        </section>
      )}

      <footer>
        Read-only inspection. No course progress or assessment actions are performed.
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

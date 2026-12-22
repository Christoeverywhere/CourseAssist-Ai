import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type PageData = {
  title: string;
  url: string;
  headings: string[];
  text: string;
  captionTrackUrls: string[];
  extractedAt: string;
};

function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [status, setStatus] = useState("Ready to inspect the active Coursera tab.");

  async function inspectPage() {
    setStatus("Inspecting page…");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus("No active tab found.");
      return;
    }
    try {
      const result = await chrome.tabs.sendMessage(tab.id, {
        type: "COURSE_ASSIST_EXTRACT_PAGE"
      });
      setPage(result as PageData);
      setStatus("Read-only extraction complete.");
    } catch {
      setStatus("Open a Coursera page and reload it, then try again.");
    }
  }

  return (
    <main>
      <header>
        <div className="mark">CA</div>
        <div>
          <h1>Course Assist AI</h1>
          <p>Course intelligence and security research</p>
        </div>
      </header>
      <button onClick={inspectPage}>Inspect current course page</button>
      <p className="status">{status}</p>
      {page && (
        <section>
          <h2>{page.title}</h2>
          <p className="url">{page.url}</p>
          <h3>Headings ({page.headings.length})</h3>
          <ul>{page.headings.map((heading, i) => <li key={i}>{heading}</li>)}</ul>
          <h3>Extracted text</h3>
          <pre>{page.text || "No readable text found."}</pre>
          <h3>Caption tracks ({page.captionTrackUrls.length})</h3>
          <p>{page.captionTrackUrls.length ? "Caption track references detected." : "No caption tracks detected in page markup."}</p>
        </section>
      )}
      <footer>Read-only inspection. No course progress or assessment actions are performed.</footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

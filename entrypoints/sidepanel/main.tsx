import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { suggestQuizAnswer } from "../../src/ai/openai";
import "./style.css";

type PageData = {
  title: string;
  url: string;
  headings: string[];
  text: string;
  captionTrackUrls: string[];
  extractedAt: string;
};
type QuizData = { text: string; found: boolean };
type VideoResult = { count: number; rates: number[] };

function isPageData(value: unknown): value is PageData {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return typeof page.title === "string" && typeof page.url === "string" &&
    Array.isArray(page.headings) && typeof page.text === "string" &&
    Array.isArray(page.captionTrackUrls) && typeof page.extractedAt === "string";
}

function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [status, setStatus] = useState("Open a Coursera lesson to get started.");
  const [isLoading, setIsLoading] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [keySaved, setKeySaved] = useState(false);
  const [quiz, setQuiz] = useState("");
  const [answer, setAnswer] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [videoStatus, setVideoStatus] = useState("Video controls not checked yet.");

  useEffect(() => {
    void browser.storage.local.get(["courseAssistApiKey", "courseAssistModel"]).then((saved) => {
      if (typeof saved.courseAssistApiKey === "string") {
        setApiKey(saved.courseAssistApiKey);
        setKeySaved(Boolean(saved.courseAssistApiKey));
      }
      if (typeof saved.courseAssistModel === "string" && saved.courseAssistModel) {
        setModel(saved.courseAssistModel);
      }
    });
  }, []);

  async function activeCourseraTab() {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url?.startsWith("https://www.coursera.org/")) {
      throw new Error("Open a page on www.coursera.org first.");
    }
    return tab;
  }

  async function sendPageMessage<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
    const tab = await activeCourseraTab();
    return await browser.tabs.sendMessage(tab.id!, { type, ...extra }) as T;
  }

  async function inspectPage() {
    setIsLoading(true);
    setPage(null);
    setStatus("Inspecting the active Coursera tab…");
    try {
      const result: unknown = await sendPageMessage("COURSE_ASSIST_EXTRACT_PAGE");
      if (!isPageData(result)) throw new Error("Unexpected page response. Reload the Coursera tab.");
      setPage(result);
      setStatus("Course page inspected.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not inspect this page. Reload and retry.");
    } finally {
      setIsLoading(false);
    }
  }

  async function setPlaybackRate(rate: number) {
    try {
      const result = await sendPageMessage<VideoResult>("COURSE_ASSIST_SET_VIDEO_RATE", { rate });
      setVideoStatus(result.count ? `Set ${result.count} video(s) to ${rate}×.` : "No HTML5 video found on this page.");
    } catch (error) {
      setVideoStatus(error instanceof Error ? error.message : "Could not change playback speed.");
    }
  }

  async function readQuiz() {
    setAnswer("");
    try {
      const result = await sendPageMessage<QuizData>("COURSE_ASSIST_EXTRACT_VISIBLE_QUIZ");
      setQuiz(result.text);
      setStatus(result.found ? "Visible quiz text captured. Review it before requesting a suggestion." : "No quiz text was detected.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read visible quiz text.");
    }
  }

  async function saveSettings() {
    await browser.storage.local.set({ courseAssistApiKey: apiKey.trim(), courseAssistModel: model.trim() || "gpt-4o-mini" });
    setKeySaved(Boolean(apiKey.trim()));
    setStatus("AI settings saved locally in this browser profile.");
  }

  async function getSuggestion() {
    if (!apiKey.trim()) {
      setStatus("Add your API key and save settings first.");
      return;
    }
    if (!quiz.trim()) {
      setStatus("Capture visible quiz text first.");
      return;
    }
    setAiBusy(true);
    setAnswer("");
    try {
      const result = await suggestQuizAnswer({ apiKey: apiKey.trim(), model: model.trim() || "gpt-4o-mini", questionText: quiz });
      setAnswer(result);
      setStatus("AI suggestion generated. Check it against your course materials.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "AI request failed.");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <main>
      <header>
        <div className="mark" aria-hidden="true">CA</div>
        <div><h1>Course Assist AI</h1><p>Live course controls and AI quiz assistance</p></div>
      </header>

      <section className="panel">
        <h2>Course page</h2>
        <button type="button" onClick={inspectPage} disabled={isLoading}>{isLoading ? "Inspecting…" : "Inspect current course page"}</button>
        {page && <p className="muted">{page.title} · {page.headings.length} headings · {page.captionTrackUrls.length} caption tracks</p>}
      </section>

      <section className="panel">
        <h2>Video playback</h2>
        <p className="muted">Change playback speed for videos on the current page. This does not mark lessons complete.</p>
        <div className="rates">
          {[1, 1.5, 2, 2.5, 3].map((rate) => <button className="secondary" type="button" key={rate} onClick={() => void setPlaybackRate(rate)}>{rate}×</button>)}
        </div>
        <p className="muted" role="status">{videoStatus}</p>
      </section>

      <section className="panel">
        <h2>AI quiz assistance</h2>
        <p className="muted">Capture the question and choices currently visible on the page, then ask your configured AI provider for a suggested answer. You review and submit any response yourself.</p>
        <button type="button" onClick={readQuiz}>Capture visible quiz</button>
        <textarea aria-label="Visible quiz text" value={quiz} onChange={(event) => setQuiz(event.target.value)} placeholder="Captured quiz text appears here. You can edit it." rows={7} />
        <label htmlFor="model">Model</label>
        <input id="model" value={model} onChange={(event) => setModel(event.target.value)} />
        <label htmlFor="api-key">OpenAI API key</label>
        <input id="api-key" type="password" autoComplete="off" value={apiKey} onChange={(event) => { setApiKey(event.target.value); setKeySaved(false); }} placeholder="sk-…" />
        <button className="secondary" type="button" onClick={saveSettings}>Save AI settings locally</button>
        <p className="muted">{keySaved ? "API key saved in local extension storage." : "API key is not saved yet."}</p>
        <button type="button" onClick={getSuggestion} disabled={aiBusy}>{aiBusy ? "Asking AI…" : "Generate answer suggestion"}</button>
        {answer && <><h3>AI suggestion</h3><pre>{answer}</pre></>}
      </section>

      <p className="status" role="status" aria-live="polite">{status}</p>
      <footer>Read-only Coursera integration. No completion records are forged and no quiz answers are submitted automatically. API keys stay in local extension storage.</footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

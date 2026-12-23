import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { AI_PROVIDERS, listProviderModels, suggestQuizAnswer, type AiProvider } from "../../src/ai/providers";
import type { CourseSnapshot, CourseActivity } from "../../src/course/course-detector";
import type { VisibleQuiz, QuizChoiceSelection } from "../../src/quiz/extract-visible-quiz";
import "./style.css";

type VideoSeekResult = { success: boolean; currentTime?: number; duration?: number; targetTime?: number; error?: string };

function isCourseSnapshot(value: unknown): value is CourseSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Record<string, unknown>;
  return typeof snapshot.title === "string" &&
    typeof snapshot.url === "string" &&
    typeof snapshot.pageKind === "string" &&
    Array.isArray(snapshot.activities) &&
    Array.isArray(snapshot.headings) &&
    typeof snapshot.text === "string" &&
    Array.isArray(snapshot.captionTrackUrls) &&
    typeof snapshot.extractedAt === "string";
}

function kindLabel(kind: CourseActivity["kind"]): string {
  return ({ lecture: "Lecture", quiz: "Quiz", assignment: "Assignment", reading: "Reading", discussion: "Discussion", lab: "Lab", other: "Activity" })[kind];
}

function App() {
  const [snapshot, setSnapshot] = useState<CourseSnapshot | null>(null);
  const [status, setStatus] = useState("Open a Coursera course or lesson, then scan the page.");
  const [scanning, setScanning] = useState(false);
  const [provider, setProvider] = useState<AiProvider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [apiKeys, setApiKeys] = useState<Partial<Record<AiProvider, string>>>({});
  const [model, setModel] = useState("gpt-4o-mini");
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [quizText, setQuizText] = useState("");
  const [quizBusy, setQuizBusy] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [runnerStatus, setRunnerStatus] = useState("");
  const [activeSection, setActiveSection] = useState<"course" | "quiz" | "settings">("course");

  useEffect(() => {
    void browser.storage.local.get(["courseAssistAutoRun", "courseAssistRunStatus"]).then((saved) => {
      setAutoRunning(saved.courseAssistAutoRun === true);
      const runner = saved.courseAssistRunStatus as { message?: string; completed?: number; total?: number } | undefined;
      if (runner?.message) setRunnerStatus(runner.message);
    });
    const onStorageChanged = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
      if (areaName !== "local") return;
      if (changes.courseAssistAutoRun) setAutoRunning(changes.courseAssistAutoRun.newValue === true);
      const value = changes.courseAssistRunStatus?.newValue as { message?: string; completed?: number; total?: number } | undefined;
      if (value?.message) setRunnerStatus(value.message);
    };
    browser.storage.onChanged.addListener(onStorageChanged);
    return () => browser.storage.onChanged.removeListener(onStorageChanged);
    void browser.storage.local.get(["courseAssistApiKey", "courseAssistApiKeys", "courseAssistModel", "courseAssistProvider"]).then((saved) => {
      const savedProvider = typeof saved.courseAssistProvider === "string" && AI_PROVIDERS.some((item) => item.id === saved.courseAssistProvider)
        ? saved.courseAssistProvider as AiProvider
        : "openai";
      const storedKeys = saved.courseAssistApiKeys && typeof saved.courseAssistApiKeys === "object"
        ? saved.courseAssistApiKeys as Partial<Record<AiProvider, string>>
        : {};
      // Migrate the previous single-key setting to the currently selected provider.
      if (!storedKeys[savedProvider] && typeof saved.courseAssistApiKey === "string") {
        storedKeys[savedProvider] = saved.courseAssistApiKey;
      }
      setProvider(savedProvider);
      setApiKeys(storedKeys);
      setApiKey(storedKeys[savedProvider] ?? "");
      setKeySaved(Boolean(storedKeys[savedProvider]));
      if (typeof saved.courseAssistModel === "string" && saved.courseAssistModel) setModel(saved.courseAssistModel);
    });
  }, []);

  async function getActiveTab() {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url?.startsWith("https://www.coursera.org/")) {
      throw new Error("Open a page on www.coursera.org first.");
    }
    return tab;
  }

  async function sendMessage<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
    const tab = await getActiveTab();
    return await browser.tabs.sendMessage(tab.id!, { type, ...extra }) as T;
  }

  async function scanCourse() {
    setScanning(true);
    setStatus("Scanning the current Coursera page…");
    try {
      const result: unknown = await sendMessage("COURSE_ASSIST_GET_COURSE_SNAPSHOT");
      if (!isCourseSnapshot(result)) throw new Error("The page returned an unexpected response. Reload Coursera and try again.");
      setSnapshot(result);
      setStatus(`Detected ${result.activities.length} course activities on this page.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not scan this page.");
    } finally {
      setScanning(false);
    }
  }

  async function openActivity(activity: CourseActivity) {
    try {
      const tab = await getActiveTab();
      await browser.tabs.update(tab.id!, { url: activity.url });
      setStatus(`Opening ${activity.title}…`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not open that activity.");
    }
  }

  async function jumpVideoToEnd() {
    setVideoBusy(true);
    try {
      const result = await sendMessage<VideoSeekResult>("COURSE_ASSIST_JUMP_VIDEO_TO_END");
      setStatus(result.success
        ? `Jumped to the final second (${Math.floor(result.targetTime ?? 0)}s of ${Math.floor(result.duration ?? 0)}s).`
        : result.error ?? "Could not seek this video.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not seek this video.");
    } finally {
      setVideoBusy(false);
    }
  }

  async function startAutoRun() {
    setVideoBusy(true);
    try {
      const result = await sendMessage<{ success: boolean; message: string }>("COURSE_ASSIST_START_AUTO_RUN");
      setAutoRunning(result.success);
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not start course automation.");
    } finally {
      setVideoBusy(false);
    }
  }

  async function stopAutoRun() {
    try {
      const result = await sendMessage<{ success: boolean; message: string }>("COURSE_ASSIST_STOP_AUTO_RUN");
      setAutoRunning(false);
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not stop course automation.");
    }
  }

  async function captureQuiz() {
    try {
      const result = await sendMessage<VisibleQuiz>("COURSE_ASSIST_CAPTURE_QUIZ");
      setQuizText(result.text);
      setStatus(result.found ? `Captured ${result.questions.length} visible question group(s). Review the extraction before asking AI.` : "No quiz question groups were detected. You can paste the visible question text below.");
      setActiveSection("quiz");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not capture visible quiz content.");
    }
  }

  function changeProvider(nextProvider: AiProvider) {
    setProvider(nextProvider);
    setApiKey(apiKeys[nextProvider] ?? "");
    setKeySaved(Boolean(apiKeys[nextProvider]));
    setModel(AI_PROVIDERS.find((item) => item.id === nextProvider)?.defaultModel ?? "");
    setAvailableModels([]);
    setKeySaved(false);
  }

  async function loadModels() {
    setLoadingModels(true);
    setAvailableModels([]);
    try {
      const models = await listProviderModels(provider, apiKey);
      setAvailableModels(models);
      setStatus(models.length
        ? `Loaded ${models.length} model IDs. Choose one or type any model ID supported by this provider.`
        : "The provider returned no models. You can still enter a model ID manually.");
    } catch (error) {
      setStatus(error instanceof Error
        ? `${error.message} You can still type a model ID manually.`
        : "Could not load models. Enter a model ID manually.");
    } finally {
      setLoadingModels(false);
    }
  }

  async function saveSettings() {
    await browser.storage.local.set({
      courseAssistProvider: provider,
      courseAssistApiKeys: { ...apiKeys, [provider]: apiKey.trim() },
      courseAssistApiKey: apiKey.trim(),
      courseAssistModel: model.trim(),
    });
    setKeySaved(Boolean(apiKey.trim()));
    setStatus("AI provider, model and API key saved in local extension storage.");
  }

  async function markSuggestedAnswers(answerText: string) {
    const selections: QuizChoiceSelection[] = answerText.split(/\r?\n/)
      .map((line) => {
        const match = line.trim().match(/^(?:question\s*)?(\d+)\s*[:.)-]\s*([A-Z])\b/i);
        if (!match) return null;
        const questionIndex = Number(match[1]) - 1;
        const optionIndex = match[2].toUpperCase().charCodeAt(0) - 65;
        return questionIndex >= 0 && optionIndex >= 0 && optionIndex < 26
          ? { questionIndex, optionIndex }
          : null;
      })
      .filter((item): item is QuizChoiceSelection => item !== null);
    if (!selections.length) {
      setStatus("The AI did not return usable option letters. Nothing was selected; try again.");
      return;
    }
    try {
      const result = await sendMessage<{ selected: number; unmatched: string[] }>(
        "COURSE_ASSIST_SELECT_QUIZ_ANSWERS",
        { selections },
      );
      setStatus(result.selected
        ? `Automatically selected ${result.selected} answer choice(s). ${result.unmatched.length ? `${result.unmatched.length} could not be matched; please check those questions. ` : ""}Nothing was submitted.`
        : "No answer choices could be selected. Check that the same quiz questions are still visible.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not mark the suggested answers.");
    }
  }

  async function requestSuggestion() {
    if (!apiKey.trim()) { setStatus(`Add your ${AI_PROVIDERS.find((item) => item.id === provider)?.label ?? "AI provider"} API key in Settings first.`); setActiveSection("settings"); return; }
    if (!model.trim()) { setStatus("Enter a model ID in Settings first."); setActiveSection("settings"); return; }
    if (!quizText.trim()) { setStatus("Capture a quiz or paste question text first."); return; }
    setQuizBusy(true);
    try {
      const result = await suggestQuizAnswer({
        provider,
        apiKey: apiKey.trim(),
        model: model.trim(),
        questionText: quizText,
      });
      setStatus("AI answers received. Selecting matching options…");
      await markSuggestedAnswers(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The AI request failed.");
    } finally {
      setQuizBusy(false);
    }
  }

  const activities = snapshot?.activities ?? [];
  const grouped = (["lecture", "reading", "quiz", "assignment", "discussion", "lab", "other"] as const)
    .map((kind) => ({ kind, items: activities.filter((item) => item.kind === kind) }))
    .filter((group) => group.items.length > 0);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-mark">CA</div>
        <div className="brand-copy"><h1>CourseAssist <span>AI</span></h1><p>Course-aware learning companion</p></div>
        <div className="live-dot" title="Extension ready" />
      </header>

      <nav className="tabs" aria-label="Extension sections">
        <button className={activeSection === "course" ? "tab active" : "tab"} onClick={() => setActiveSection("course")}>Course</button>
        <button className={activeSection === "quiz" ? "tab active" : "tab"} onClick={() => setActiveSection("quiz")}>AI quiz</button>
        <button className={activeSection === "settings" ? "tab active" : "tab"} onClick={() => setActiveSection("settings")}>Settings</button>
      </nav>

      {activeSection === "course" && <>
        <section className="hero-card">
          <div className="eyebrow">CURRENT PAGE</div>
          <h2>{snapshot?.title ?? "Your course workspace"}</h2>
          <p>{snapshot ? `${kindLabel(snapshot.pageKind === "course" || snapshot.pageKind === "unknown" ? "other" : snapshot.pageKind)} page · ${activities.length} detected activities` : "Scan a Coursera page to map its visible learning activities."}</p>
          <button className="primary-button" onClick={scanCourse} disabled={scanning}>{scanning ? "Scanning page…" : "Scan current course"}</button>
        </section>

        <section className="section-card">
          <div className="section-heading"><div><h3>Course Auto-Runner</h3><p>Fast-forward videos and complete visible readings</p></div><span className="mini-tag">{autoRunning ? "RUNNING" : "READY"}</span></div>
          <button className="primary-button video-skip-button" onClick={() => void startAutoRun()} disabled={videoBusy || autoRunning}>{videoBusy ? "Starting…" : "Start course automation"}</button>
          <button className="secondary-button" onClick={() => void stopAutoRun()} disabled={!autoRunning}>Stop automation</button>
          <p className="inline-status">The runner builds an ordered queue from the visible course outline, fast-forwards each video, and processes reading pages by scrolling to the bottom and clicking Coursera’s completion control before moving on. Expand all course-outline modules before starting. It pauses on quizzes, assignments, labs or discussions rather than falsely marking them complete.</p>
          {runnerStatus && <p className="inline-status" role="status" aria-live="polite">Runner: {runnerStatus}</p>}
          
          <button className="secondary-button" onClick={() => void jumpVideoToEnd()} disabled={videoBusy}>Jump current video to final second</button>
        </section>

        <section className="section-card">
          <div className="section-heading"><div><h3>Course activities</h3><p>Detected from visible links on this page</p></div><span className="count-pill">{activities.length}</span></div>
          {!snapshot && <div className="empty-state">Scan the current page to see detected lectures, readings, quizzes and other activities.</div>}
          {snapshot && activities.length === 0 && <div className="empty-state">No activity links were detected here. Open the course outline or module page and scan again.</div>}
          {grouped.map((group) => <div className="activity-group" key={group.kind}>
            <div className="group-title">{kindLabel(group.kind)} <span>{group.items.length}</span></div>
            {group.items.map((activity) => <div className="activity-row" key={activity.url}>
              <div className="activity-icon">{group.kind === "lecture" ? "▶" : group.kind === "quiz" ? "?" : group.kind === "reading" ? "▤" : "◈"}</div>
              <div className="activity-copy"><strong>{activity.title}</strong><small>{activity.current ? "Current page" : kindLabel(activity.kind)}</small></div>
              <button className="open-button" onClick={() => void openActivity(activity)} disabled={activity.current}>Open</button>
            </div>)}
          </div>)}
          {snapshot && <p className="inline-status">Scanned {new Date(snapshot.extractedAt).toLocaleTimeString()} · Captions: {snapshot.captionTrackUrls.length}</p>}
        </section>
      </>}

      {activeSection === "quiz" && <section className="section-card">
        <div className="section-heading"><div><h3>AI quiz assistance</h3><p>Extract visible questions and request an explanation</p></div></div>
        <button className="primary-button" onClick={captureQuiz}>Capture visible quiz</button>
        <label htmlFor="quiz-text">Question and choices</label>
        <textarea id="quiz-text" rows={9} value={quizText} onChange={(event) => setQuizText(event.target.value)} placeholder="Capture the visible quiz or paste the question and answer choices here." />
        <button className="primary-button" onClick={requestSuggestion} disabled={quizBusy}>{quizBusy ? "Generating suggestion…" : "Ask AI for a suggestion"}</button>
        <p className="inline-status">After AI analysis, matching visible choices are selected automatically. Nothing is submitted.</p>
      </section>}

      {activeSection === "settings" && <section className="section-card">
        <div className="section-heading"><div><h3>AI provider</h3><p>Use your own key with models from multiple providers</p></div></div>
        <label htmlFor="provider">Provider</label>
        <select id="provider" value={provider} onChange={(event) => changeProvider(event.target.value as AiProvider)}>
          {AI_PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <label htmlFor="api-key">{AI_PROVIDERS.find((item) => item.id === provider)?.label ?? "Provider"} API key</label>
        <input id="api-key" type="password" autoComplete="off" value={apiKey} onChange={(event) => { setApiKey(event.target.value); setApiKeys((current) => ({ ...current, [provider]: event.target.value })); setKeySaved(false); }} placeholder="Paste this provider's API key" />
        <label htmlFor="model">Model ID</label>
        <input id="model" list="available-models" value={model} onChange={(event) => setModel(event.target.value)} placeholder={AI_PROVIDERS.find((item) => item.id === provider)?.modelHint ?? "Enter provider model ID"} />
        <datalist id="available-models">
          {availableModels.map((item) => <option key={item} value={item} />)}
        </datalist>
        <button className="secondary-button" onClick={loadModels} disabled={loadingModels || !apiKey.trim()}>{loadingModels ? "Loading models…" : "Load available models"}</button>
        <p className="inline-status">Model IDs are provider-specific. Load the models your key can access, or type any supported model ID manually. Model availability and billing depend on your provider account.</p>
        <button className="primary-button" onClick={saveSettings}>Save settings</button>
        <p className="inline-status">{keySaved ? "Provider settings and API key saved locally in this browser profile." : "Your API key is stored in local extension storage, not synced. Never share or commit it."}</p>
      </section>}

      <div className="status-bar" role="status" aria-live="polite"><span className="status-indicator" />{status}</div>
      <footer>Course Auto-Runner · AI quiz assistance</footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

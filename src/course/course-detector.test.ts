import { beforeEach, describe, expect, it } from "vitest";
import { classifyActivity, detectCourseSnapshot, detectPageKind } from "./course-detector";

beforeEach(() => { document.body.innerHTML = ""; });

describe("course activity detection", () => {
  it("classifies common course activity URLs and page types", () => {
    expect(classifyActivity("https://www.coursera.org/learn/example/lecture/intro")).toBe("lecture");
    expect(classifyActivity("https://www.coursera.org/learn/example/quiz/week-1")).toBe("quiz");
    expect(classifyActivity("https://www.coursera.org/learn/example/assignment/project")).toBe("assignment");
    expect(classifyActivity("https://www.coursera.org/learn/example/reading/article")).toBe("reading");
    expect(detectPageKind("https://www.coursera.org/learn/example/lecture/intro")).toBe("lecture");
    expect(detectPageKind("https://www.coursera.org/learn/example")).toBe("course");
  });

  it("collects learner-visible course activities and removes duplicate URLs", () => {
    document.body.innerHTML = `
      <main>
        <h1>Machine Learning</h1>
        <h2>Week 1</h2>
        <a href="/learn/ml/lecture/intro">Introduction</a>
        <a href="/learn/ml/lecture/intro">Introduction duplicate</a>
        <a href="/learn/ml/quiz/checkpoint">Checkpoint quiz</a>
        <a href="/learn/ml/reading/notes">Reading notes</a>
        <a href="https://example.com/outside">External link</a>
      </main>`;

    const snapshot = detectCourseSnapshot(document, "https://www.coursera.org/learn/ml");
    expect(snapshot.title).toBe("Machine Learning");
    expect(snapshot.pageKind).toBe("course");
    expect(snapshot.activities).toHaveLength(3);
    expect(snapshot.activities.map((activity) => activity.kind)).toEqual(["lecture", "quiz", "reading"]);
  });

  it("marks the active activity without making progress claims", () => {
    document.body.innerHTML = `<main><h1>Lesson</h1><a href="/learn/ml/lecture/intro">Intro</a></main>`;
    const url = "https://www.coursera.org/learn/ml/lecture/intro";
    const snapshot = detectCourseSnapshot(document, url);
    expect(snapshot.pageKind).toBe("lecture");
    expect(snapshot.activities[0].current).toBe(true);
    expect(snapshot).not.toHaveProperty("completionPercent");
  });
});

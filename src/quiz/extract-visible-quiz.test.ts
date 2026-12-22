import { beforeEach, describe, expect, it } from "vitest";
import { extractVisibleQuiz } from "./extract-visible-quiz";

beforeEach(() => { document.body.innerHTML = ""; });

describe("extractVisibleQuiz", () => {
  it("extracts prompts and labelled choices from visible question groups", () => {
    document.body.innerHTML = `
      <main>
        <fieldset>
          <legend>Which algorithm minimizes squared error?</legend>
          <label><input type="radio" name="q1" value="a"> Linear regression</label>
          <label><input type="radio" name="q1" value="b"> K-means</label>
        </fieldset>
      </main>`;
    const result = extractVisibleQuiz(document);
    expect(result.found).toBe(true);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].prompt).toContain("Which algorithm minimizes squared error?");
    expect(result.questions[0].choices).toEqual(["Linear regression", "K-means"]);
  });

  it("returns a clear empty result when no question controls are present", () => {
    document.body.innerHTML = "<main><h1>Lecture video</h1><p>Welcome to week one.</p></main>";
    expect(extractVisibleQuiz(document)).toEqual({ questions: [], text: "", found: false });
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { extractVisibleQuiz, markVisibleQuizAnswers } from "./extract-visible-quiz";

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

  it("keeps separate fieldsets as separate questions and excludes option text from the prompt", () => {
    document.body.innerHTML = `
      <main>
        <fieldset>
          <legend>Which token is the focus of the question?</legend>
          <label><input type="radio" name="q1"> The word ‘apple’</label>
          <label><input type="radio" name="q1"> The word ‘love’</label>
        </fieldset>
        <fieldset>
          <legend>What is the embedding dimensionality?</legend>
          <label><input type="radio" name="q2"> 2</label>
          <label><input type="radio" name="q2"> 4</label>
        </fieldset>
      </main>`;
    const result = extractVisibleQuiz(document);
    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].prompt).toContain("Which token");
    expect(result.questions[0].choices).toEqual(["The word ‘apple’", "The word ‘love’"]);
    expect(result.questions[1].prompt).toContain("embedding dimensionality");
    expect(result.questions[1].choices).toEqual(["2", "4"]);
  });

  it("marks choices by question and option index rather than global label text", () => {
    document.body.innerHTML = `
      <main>
        <fieldset>
          <legend>Question one?</legend>
          <label><input type="radio" name="q1"> Wrong option</label>
          <label><input type="radio" name="q1"> Correct option</label>
        </fieldset>
        <fieldset>
          <legend>Question two?</legend>
          <label><input type="radio" name="q2"> Correct option</label>
          <label><input type="radio" name="q2"> Wrong option</label>
        </fieldset>
      </main>`;
    const result = markVisibleQuizAnswers(document, [
      { questionIndex: 0, optionIndex: 1 },
      { questionIndex: 1, optionIndex: 0 },
    ]);
    expect(result).toEqual({ selected: 2, unmatched: [] });
    const inputs = Array.from(document.querySelectorAll("input[type='radio']")) as HTMLInputElement[];
    expect(inputs.map((input) => input.checked)).toEqual([false, true, true, false]);
  });
});

export type QuizQuestion = { prompt: string; choices: string[] };
export type VisibleQuiz = { questions: QuizQuestion[]; text: string; found: boolean };

function textOf(element: Element): string {
  const node = element as HTMLElement;
  return (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function extractVisibleQuiz(doc: Document): VisibleQuiz {
  const selectors = [
    '[data-testid*="question" i]',
    '[class*="question" i]',
    "fieldset",
    '[role="radiogroup"]',
    '[role="group"]',
  ];
  const candidates = Array.from(doc.querySelectorAll(selectors.join(",")))
    .filter((element) => textOf(element).length > 12)
    .sort((a, b) => textOf(a).length - textOf(b).length);

  const selected: Element[] = [];
  for (const candidate of candidates) {
    const candidateText = textOf(candidate);
    if (selected.some((parent) => textOf(parent).includes(candidateText))) continue;
    selected.push(candidate);
  }

  const questions: QuizQuestion[] = selected.slice(0, 30).map((block) => {
    const choices = unique(Array.from(block.querySelectorAll(
      'label, [role="radio"], [role="checkbox"], input[type="radio"], input[type="checkbox"]',
    )).map((choice) => {
      if (choice instanceof HTMLInputElement) {
        const label = choice.labels?.[0];
        return label ? textOf(label) : choice.getAttribute("value") ?? "";
      }
      return textOf(choice);
    })).filter((choice) => choice.length <= 500);
    return { prompt: textOf(block).slice(0, 3000), choices };
  }).filter((question) => question.prompt.length > 0);

  const text = questions.map((question, index) => [
    `Question ${index + 1}: ${question.prompt}`,
    ...(question.choices.length ? [`Choices: ${question.choices.join(" | ")}`] : []),
  ].join("\n")).join("\n\n").slice(0, 12_000);

  return { questions, text, found: questions.length > 0 && text.length > 0 };
}

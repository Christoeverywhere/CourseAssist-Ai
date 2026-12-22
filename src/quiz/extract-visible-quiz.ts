export type QuizQuestion = { prompt: string; choices: string[] };
export type VisibleQuiz = { questions: QuizQuestion[]; text: string; found: boolean };

function textOf(element: Element): string {
  const node = element as HTMLElement;
  return (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function choiceText(choice: Element): string {
  if (choice instanceof HTMLInputElement) {
    const label = choice.labels?.[0];
    return label ? textOf(label).replace(/^\\s*[○◯◉●]\\s*/, "") : choice.getAttribute("value") ?? "";
  }
  const label = choice.closest("label");
  return textOf(label ?? choice).replace(/^\\s*[○◯◉●]\\s*/, "");
}

function extractChoices(block: Element): string[] {
  return unique(Array.from(block.querySelectorAll(
    'label, [role="radio"], [role="checkbox"], input[type="radio"], input[type="checkbox"]',
  )).map(choiceText)).filter((choice) => choice.length > 0 && choice.length <= 500);
}

function extractPrompt(block: Element, choices: string[]): string {
  const promptNode = block.querySelector("legend, [data-testid*='prompt' i], [class*='prompt' i], h1, h2, h3, h4, p");
  if (promptNode) return textOf(promptNode).slice(0, 3000);
  let prompt = textOf(block);
  for (const choice of choices) prompt = prompt.replace(choice, " ");
  return prompt.replace(/\\s+/g, " ").trim().slice(0, 3000);
}

export function extractVisibleQuiz(doc: Document): VisibleQuiz {
  // Coursera commonly renders each question as a fieldset or ARIA radio group.
  // Prefer these semantic question containers so option rows are not mistaken for separate questions.
  const semanticGroups = Array.from(doc.querySelectorAll("fieldset, [role='radiogroup'], [role='group']"))
    .filter((element) => extractChoices(element).length > 0);

  let blocks: Element[];
  if (semanticGroups.length > 0) {
    blocks = semanticGroups.filter((candidate) =>
      !semanticGroups.some((other) => other !== candidate && other.contains(candidate)),
    );
  } else {
    // Fallback for custom course widgets without semantic grouping.
    const candidates = Array.from(doc.querySelectorAll(
      '[data-testid*="question" i], [class*="question" i]',
    )).filter((element) => extractChoices(element).length > 0)
      .sort((a, b) => textOf(a).length - textOf(b).length);
    blocks = [];
    for (const candidate of candidates) {
      if (blocks.some((parent) => parent.contains(candidate))) continue;
      blocks.push(candidate);
    }
  }

  const questions: QuizQuestion[] = blocks.slice(0, 30).map((block) => {
    const choices = extractChoices(block);
    return { prompt: extractPrompt(block, choices), choices };
  }).filter((question) => question.prompt.length > 0 && question.choices.length > 0);

  const text = questions.map((question, index) => [
    `Question ${index + 1}: ${question.prompt}`,
    `Choices: ${question.choices.join(" | ")}`,
  ].join("\\n")).join("\\n\\n").slice(0, 12_000);

  return { questions, text, found: questions.length > 0 && text.length > 0 };
}

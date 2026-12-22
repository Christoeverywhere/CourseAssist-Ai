export type QuizQuestion = { prompt: string; choices: string[] };
export type VisibleQuiz = { questions: QuizQuestion[]; text: string; found: boolean };
export type QuizChoiceSelection = { questionIndex: number; optionIndex: number };

function textOf(element: Element): string {
  const node = element as HTMLElement;
  return (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function choiceText(choice: Element): string {
  if (choice instanceof HTMLInputElement) {
    const label = choice.labels?.[0];
    return label ? textOf(label).replace(/^\s*[○◯◉●]\s*/, "") : choice.getAttribute("value") ?? "";
  }
  const label = choice.closest("label");
  return textOf(label ?? choice).replace(/^\s*[○◯◉●]\s*/, "");
}

function choiceElements(block: Element): Element[] {
  const raw = Array.from(block.querySelectorAll(
    'label, [role="radio"], [role="checkbox"], input[type="radio"], input[type="checkbox"]',
  ));
  const elements: Element[] = [];
  const seen = new Set<string>();
  for (const element of raw) {
    const label = element instanceof HTMLInputElement ? element.labels?.[0] : element.closest("label");
    const target = label ?? element;
    const value = choiceText(target);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    elements.push(target);
  }
  return elements;
}

function extractChoices(block: Element): string[] {
  return unique(choiceElements(block).map(choiceText)).filter((choice) => choice.length > 0 && choice.length <= 500);
}

function questionBlocks(doc: Document): Element[] {
  const semanticGroups = Array.from(doc.querySelectorAll("fieldset, [role='radiogroup'], [role='group']"))
    .filter((element) => extractChoices(element).length > 0);
  if (semanticGroups.length > 0) {
    return semanticGroups.filter((candidate) =>
      !semanticGroups.some((other) => other !== candidate && other.contains(candidate)),
    ).slice(0, 30);
  }
  const candidates = Array.from(doc.querySelectorAll(
    '[data-testid*="question" i], [class*="question" i]',
  )).filter((element) => extractChoices(element).length > 0)
    .sort((a, b) => textOf(a).length - textOf(b).length);
  const blocks: Element[] = [];
  for (const candidate of candidates) {
    if (blocks.some((parent) => parent.contains(candidate))) continue;
    blocks.push(candidate);
  }
  return blocks.slice(0, 30);
}

function extractPrompt(block: Element, choices: string[]): string {
  const promptNode = block.querySelector("legend, [data-testid*='prompt' i], [class*='prompt' i], h1, h2, h3, h4, p");
  if (promptNode) return textOf(promptNode).slice(0, 3000);
  let prompt = textOf(block);
  for (const choice of choices) prompt = prompt.replace(choice, " ");
  return prompt.replace(/\s+/g, " ").trim().slice(0, 3000);
}

export function extractVisibleQuiz(doc: Document): VisibleQuiz {
  const blocks = questionBlocks(doc);
  const questions: QuizQuestion[] = blocks.map((block) => {
    const choices = extractChoices(block);
    return { prompt: extractPrompt(block, choices), choices };
  }).filter((question) => question.prompt.length > 0 && question.choices.length > 0);

  const text = questions.map((question, index) => [
    `Question ${index + 1}: ${question.prompt}`,
    `Choices: ${question.choices.map((choice, choiceIndex) => `${String.fromCharCode(65 + choiceIndex)}. ${choice}`).join(" | ")}`,
  ].join("\n")).join("\n\n").slice(0, 12_000);

  return { questions, text, found: questions.length > 0 && text.length > 0 };
}

export function markVisibleQuizAnswers(
  doc: Document,
  selections: QuizChoiceSelection[],
): { selected: number; unmatched: string[] } {
  const blocks = questionBlocks(doc);
  let selected = 0;
  const unmatched: string[] = [];
  for (const item of selections) {
    const block = blocks[item.questionIndex];
    const options = block ? choiceElements(block) : [];
    const option = options[item.optionIndex];
    if (!option) {
      unmatched.push(`Question ${item.questionIndex + 1}, option ${String.fromCharCode(65 + item.optionIndex)}`);
      continue;
    }
    const input = option instanceof HTMLLabelElement
      ? option.control ?? option.querySelector("input[type='radio'], input[type='checkbox']")
      : option;
    if (input instanceof HTMLInputElement) {
      if (!input.checked) (option as HTMLElement).click();
    } else if (option.getAttribute("aria-checked") !== "true") {
      (option as HTMLElement).click();
    }
    selected += 1;
  }
  return { selected, unmatched };
}

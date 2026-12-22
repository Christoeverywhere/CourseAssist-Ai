import { afterEach, describe, expect, it, vi } from "vitest";
import { suggestQuizAnswer } from "./openai";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("suggestQuizAnswer", () => {
  it("sends the question to the configured model and returns answer text", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "The correct concept is gradient descent." } }] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await suggestQuizAnswer({
      apiKey: "test-key",
      model: "gpt-4o-mini",
      questionText: "What is gradient descent?",
    });

    expect(result).toBe("The correct concept is gradient descent.");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((options.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
  });

  it("rejects empty keys and empty quiz text before making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(suggestQuizAnswer({ apiKey: "", model: "gpt-4o-mini", questionText: "Q" }))
      .rejects.toThrow("An OpenAI API key is required.");
    await expect(suggestQuizAnswer({ apiKey: "test-key", model: "gpt-4o-mini", questionText: " " }))
      .rejects.toThrow("Quiz text is empty.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Course Assist AI",
    description: "Live course playback controls and AI-assisted quiz suggestions.",
    permissions: ["storage", "tabs"],
    host_permissions: [
      "https://www.coursera.org/*",
      "https://api.openai.com/*",
      "https://generativelanguage.googleapis.com/*",
      "https://api.anthropic.com/*",
      "https://openrouter.ai/*",
      "https://api.groq.com/*",
      "https://api.mistral.ai/*",
      "https://api.deepseek.com/*",
      "https://api.x.ai/*",
      "https://api.together.xyz/*",
      "https://api.cerebras.ai/*",
      "https://api.fireworks.ai/*"
    ],
    action: {},
  },
});

import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Course Assist AI",
    description: "Live course playback controls and AI-assisted quiz suggestions.",
    permissions: ["storage", "tabs"],
    host_permissions: ["https://www.coursera.org/*", "https://api.openai.com/*"],
    action: {},
  },
});

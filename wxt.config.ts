import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Course Assist AI",
    description: "AI-assisted course content inspection and authorized security research.",
    permissions: ["storage", "activeTab", "scripting"],
    host_permissions: ["https://www.coursera.org/*"],
    side_panel: { default_path: "sidepanel.html" },
    action: { default_title: "Open Course Assist AI" }
  }
});

import { browser } from "wxt/browser";

export default defineBackground(() => {
  // Clicking the extension action opens the registered side panel.
  void browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error: unknown) => {
      console.error("Could not configure the Course Assist AI side panel:", error);
    });

  console.info("Course Assist AI background worker ready");
});

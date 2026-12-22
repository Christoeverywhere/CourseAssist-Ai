export default defineBackground(() => {
  // Clicking the extension action opens the registered side panel.
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  console.info("Course Assist AI background worker ready");
});

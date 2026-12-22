// 點工具列圖示就開側邊面板（圖 2 的樣子：左邊遊戲、右邊面板）。
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

// 点击图标:打开(或聚焦)一个可拖拽缩放的独立窗口,记住大小和位置。
const DEFAULT_BOUNDS = { width: 760, height: 560 };

chrome.action.onClicked.addListener(async (tab) => {
  const s = await chrome.storage.local.get({ stashWinId: null, stashBounds: DEFAULT_BOUNDS });
  await chrome.storage.local.set({ originWin: tab.windowId });
  if (s.stashWinId != null) {
    try {
      await chrome.windows.update(s.stashWinId, { focused: true, drawAttention: true });
      return;
    } catch (e) { /* 窗口已不存在,重新创建 */ }
  }
  const w = await chrome.windows.create({
    url: chrome.runtime.getURL("popup.html"),
    type: "popup",
    focused: true,
    ...s.stashBounds,
  });
  await chrome.storage.local.set({ stashWinId: w.id });
});

chrome.windows.onRemoved.addListener(async (id) => {
  const { stashWinId } = await chrome.storage.local.get({ stashWinId: null });
  if (id === stashWinId) await chrome.storage.local.set({ stashWinId: null });
});

let timer;
chrome.windows.onBoundsChanged.addListener((w) => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const { stashWinId } = await chrome.storage.local.get({ stashWinId: null });
    if (w.id !== stashWinId) return;
    const { left, top, width, height } = await chrome.windows.get(w.id);
    await chrome.storage.local.set({ stashBounds: { left, top, width, height } });
  }, 500);
});

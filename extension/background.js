import { DEFAULT_POLICY } from './core/policy.js';

const menuId = 'pasteguard-redact-selection';
// One-shot handoff held only in service worker memory.
const pendingSelections = new Map();

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: menuId,
    title: 'Redact with PasteGuard',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== menuId || !info.selectionText || tab?.id == null) return;
  const selection = info.selectionText.length > DEFAULT_POLICY.maxInputLength
    ? { tooLong: true }
    : { text: info.selectionText };
  pendingSelections.set(tab.id, selection);
  try {
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch {
    if (pendingSelections.get(tab.id) === selection) pendingSelections.delete(tab.id);
  }
});

chrome.tabs.onRemoved.addListener(tabId => pendingSelections.delete(tabId));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL('popup.html') || message?.type !== 'take-selection') return;
  const selection = pendingSelections.get(message.tabId);
  pendingSelections.delete(message.tabId);
  reply(selection ?? null);
});

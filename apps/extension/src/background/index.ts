import { ensureInitialized } from './llm-service';
import { handleMessage } from './message-handler';

/**
 * Background service worker entry point
 */
console.log('[Bubbdub] Background service worker started');

// Set up message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  return handleMessage(message, sender, sendResponse);
});

// Initialize LLM service when extension is installed/updated
chrome.runtime.onInstalled.addListener(async () => {
  console.log('[Bubbdub] Extension installed/updated');
  try {
    await ensureInitialized();
  } catch (error) {
    console.error('[Bubbdub] Failed to initialize LLM service on install:', error);
  }
});

// Try to initialize on startup (uses singleton pattern, so safe if onInstalled already ran)
ensureInitialized()
  .then((ready) => {
    if (ready) {
      console.log('[Bubbdub] LLM service initialized');
    } else {
      console.log('[Bubbdub] LLM service not configured - API key needed');
    }
  })
  .catch((error) => {
    console.error('[Bubbdub] Failed to initialize LLM service on startup:', error);
  });

// Handle extension icon click when popup is disabled
chrome.action.onClicked.addListener((tab) => {
  // If we have a popup, this won't fire
  // But if popup is disabled for some reason, we could inject content script
  if (tab.id) {
    console.log('[Bubbdub] Extension icon clicked on tab:', tab.id);
  }
});

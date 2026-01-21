import { handleMessage } from './message-handler';
import { llmService } from './llm-service';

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
  await llmService.initialize();
});

// Try to initialize on startup
llmService.initialize().then((ready) => {
  if (ready) {
    console.log('[Bubbdub] LLM service initialized');
  } else {
    console.log('[Bubbdub] LLM service not configured - API key needed');
  }
});

// Handle extension icon click when popup is disabled
chrome.action.onClicked.addListener((tab) => {
  // If we have a popup, this won't fire
  // But if popup is disabled for some reason, we could inject content script
  if (tab.id) {
    console.log('[Bubbdub] Extension icon clicked on tab:', tab.id);
  }
});

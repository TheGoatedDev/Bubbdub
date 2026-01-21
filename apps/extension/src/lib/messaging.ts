import type {
  ExtensionMessage,
  ExtractDialogMessage,
  ExtractDialogResultMessage,
  PlaybackControlMessage,
  PlaybackStateMessage,
  PlaybackCommand,
  PlaybackState,
  ErrorMessage,
  createMessage,
} from '@bubbdub/shared';
import type { DialogExtraction, PanelInfo } from '@bubbdub/shared';

/**
 * Send a message to the background script
 */
export async function sendToBackground<T extends ExtensionMessage>(
  message: Omit<T, 'timestamp'>
): Promise<ExtensionMessage> {
  const fullMessage = {
    ...message,
    timestamp: Date.now(),
  } as T;
  return chrome.runtime.sendMessage(fullMessage);
}

/**
 * Send a message to a specific tab
 */
export async function sendToTab<T extends ExtensionMessage>(
  tabId: number,
  message: Omit<T, 'timestamp'>
): Promise<ExtensionMessage | undefined> {
  const fullMessage = {
    ...message,
    timestamp: Date.now(),
  } as T;
  return chrome.tabs.sendMessage(tabId, fullMessage);
}

/**
 * Request dialog extraction from background (using base64 image data)
 */
export async function requestDialogExtraction(
  panelId: string,
  imageData: string,
  context?: string
): Promise<ExtractDialogResultMessage> {
  const message: Omit<ExtractDialogMessage, 'timestamp'> = {
    type: 'EXTRACT_DIALOG',
    payload: { panelId, imageData, context },
  };
  return sendToBackground<ExtractDialogMessage>(message) as Promise<ExtractDialogResultMessage>;
}

/**
 * Request dialog extraction from background (using image URL - bypasses CORS)
 */
export async function requestDialogExtractionByUrl(
  panelId: string,
  imageUrl: string,
  context?: string
): Promise<ExtractDialogResultMessage> {
  const message: Omit<ExtractDialogMessage, 'timestamp'> = {
    type: 'EXTRACT_DIALOG',
    payload: { panelId, imageUrl, context },
  };
  return sendToBackground<ExtractDialogMessage>(message) as Promise<ExtractDialogResultMessage>;
}

/**
 * Send playback control command
 */
export async function sendPlaybackCommand(command: PlaybackCommand): Promise<void> {
  const message: Omit<PlaybackControlMessage, 'timestamp'> = {
    type: 'PLAYBACK_CONTROL',
    payload: { command },
  };
  await sendToBackground<PlaybackControlMessage>(message);
}

/**
 * Broadcast playback state to all listeners
 */
export function broadcastPlaybackState(
  state: PlaybackState,
  currentPanel?: PanelInfo,
  currentDialogIndex?: number,
  totalDialogs?: number,
  currentSpeaker?: string
): void {
  const message: PlaybackStateMessage = {
    type: 'PLAYBACK_STATE',
    timestamp: Date.now(),
    payload: {
      state,
      currentPanel,
      currentDialogIndex,
      totalDialogs,
      currentSpeaker,
    },
  };

  // Send to all tabs with content scripts
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, message).catch(() => {
          // Tab might not have content script, ignore errors
        });
      }
    }
  });
}

/**
 * Send error message
 */
export function sendError(
  code: string,
  errorMessage: string,
  details?: unknown
): ErrorMessage {
  return {
    type: 'ERROR',
    timestamp: Date.now(),
    payload: { code, message: errorMessage, details },
  };
}

/**
 * Listen for messages in background script
 */
export function onMessage(
  handler: (
    message: ExtensionMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: ExtensionMessage) => void
  ) => boolean | void
): void {
  chrome.runtime.onMessage.addListener(handler);
}

/**
 * Listen for messages in content script
 */
export function onContentMessage(
  handler: (message: ExtensionMessage) => void
): void {
  chrome.runtime.onMessage.addListener((message: ExtensionMessage) => {
    handler(message);
  });
}

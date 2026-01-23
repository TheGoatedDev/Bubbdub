import type {
  ExtensionMessage,
  ExtractDialogMessage,
  ExtractDialogResultMessage,
  PlaybackControlMessage,
  PlaybackCommand,
  PlaybackState,
  PlaybackStateMessage,
  ErrorMessage,
  PanelInfo,
} from '@bubbdub/shared';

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
): Promise<ExtractDialogResultMessage | ErrorMessage> {
  const message: Omit<ExtractDialogMessage, 'timestamp'> = {
    type: 'EXTRACT_DIALOG',
    payload: { panelId, imageUrl, context },
  };
  return sendToBackground<ExtractDialogMessage>(message) as Promise<ExtractDialogResultMessage | ErrorMessage>;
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
        chrome.tabs.sendMessage(tab.id, message).catch((error: Error) => {
          // Expected errors when tab doesn't have content script:
          // - "Could not establish connection. Receiving end does not exist."
          // - "The message port closed before a response was received."
          const expectedErrors = [
            'Could not establish connection',
            'Receiving end does not exist',
            'message port closed',
          ];
          const isExpectedError = expectedErrors.some((msg) =>
            error.message?.includes(msg)
          );

          if (!isExpectedError) {
            // Log unexpected errors at debug level for troubleshooting
            console.debug(
              `[Bubbdub Messaging] Unexpected error broadcasting to tab ${tab.id}:`,
              error.message
            );
          }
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
 * Returns an unsubscribe function to remove the listener
 */
export function onContentMessage(
  handler: (message: ExtensionMessage) => void
): () => void {
  const listener = (message: ExtensionMessage) => {
    handler(message);
  };
  chrome.runtime.onMessage.addListener(listener);
  return () => {
    chrome.runtime.onMessage.removeListener(listener);
  };
}

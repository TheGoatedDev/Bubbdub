import type {
  ExtensionMessage,
  ExtractDialogMessage,
  PlaybackControlMessage,
} from '@bubbdub/shared';

import { sendError } from '../lib/messaging';
import { storage } from '../lib/storage';
import { ensureInitialized, fetchImageAsBase64, llmService } from './llm-service';

/**
 * Handle incoming messages from content scripts and popup
 */
export function handleMessage(
  message: ExtensionMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: ExtensionMessage) => void
): boolean {
  // Return true to indicate async response
  switch (message.type) {
    case 'EXTRACT_DIALOG':
      handleExtractDialog(message as ExtractDialogMessage, sendResponse);
      return true;

    case 'GET_SETTINGS':
      handleGetSettings(sendResponse);
      return true;

    case 'PLAYBACK_CONTROL':
      handlePlaybackControl(message as PlaybackControlMessage, sendResponse);
      return true;

    default:
      console.warn('[Bubbdub] Unknown message type received:', message.type);
      return false;
  }
}

/**
 * Handle dialog extraction request
 */
async function handleExtractDialog(
  message: ExtractDialogMessage,
  sendResponse: (response: ExtensionMessage) => void
): Promise<void> {
  try {
    // Ensure service is initialized (uses singleton pattern)
    if (!llmService.isReady()) {
      const initialized = await ensureInitialized();
      if (!initialized) {
        sendResponse(
          sendError(
            'NOT_CONFIGURED',
            'API key not configured. Please set your OpenRouter API key in the extension options.'
          )
        );
        return;
      }
    }

    // Validate payload exists
    if (!message.payload) {
      sendResponse(
        sendError('INVALID_PAYLOAD', 'Missing payload in EXTRACT_DIALOG message')
      );
      return;
    }

    const { panelId, imageData, imageUrl, context } = message.payload;

    // Get image data - either provided directly or fetch from URL
    let finalImageData = imageData;
    if (!finalImageData && imageUrl) {
      console.log('[Bubbdub] Fetching image from URL:', imageUrl.substring(0, 80));
      finalImageData = await fetchImageAsBase64(imageUrl);
    }

    if (!finalImageData) {
      sendResponse(
        sendError('NO_IMAGE', 'No image data or URL provided')
      );
      return;
    }

    // Validate required fields
    if (!panelId) {
      sendResponse(
        sendError('INVALID_PAYLOAD', 'Missing panelId in EXTRACT_DIALOG payload')
      );
      return;
    }

    const result = await llmService.extractDialog(panelId, finalImageData, context);

    sendResponse({
      type: 'EXTRACT_DIALOG_RESULT',
      timestamp: Date.now(),
      payload: {
        panelId,
        extraction: result.extraction,
        cached: result.cached,
      },
    });
  } catch (error) {
    console.error('Dialog extraction error:', error);
    sendResponse(
      sendError(
        'EXTRACTION_FAILED',
        error instanceof Error ? error.message : 'Unknown error during extraction'
      )
    );
  }
}

/**
 * Handle settings request
 */
async function handleGetSettings(
  sendResponse: (response: ExtensionMessage) => void
): Promise<void> {
  try {
    const settings = await storage.getAllSettings();

    sendResponse({
      type: 'SETTINGS_RESULT',
      timestamp: Date.now(),
      payload: {
        apiKey: settings.apiKey ? '***' : null, // Don't expose full key
        model: settings.model,
      },
    });
  } catch (error) {
    sendResponse(
      sendError(
        'SETTINGS_ERROR',
        error instanceof Error ? error.message : 'Failed to get settings'
      )
    );
  }
}

/**
 * Handle playback control commands
 * Note: Actual playback is handled in the content script
 * This just relays commands and could handle global state
 */
async function handlePlaybackControl(
  _message: PlaybackControlMessage,
  sendResponse: (response: ExtensionMessage) => void
): Promise<void> {
  // For now, just acknowledge the command
  // The content script handles actual playback
  sendResponse({
    type: 'PLAYBACK_STATE',
    timestamp: Date.now(),
    payload: {
      state: 'idle',
    },
  });
}

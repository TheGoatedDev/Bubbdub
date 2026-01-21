import type { DialogExtraction } from './dialog';
import type { PanelInfo } from './panel';

/**
 * Message types for extension communication
 */
export type MessageType =
  | 'EXTRACT_DIALOG'
  | 'EXTRACT_DIALOG_RESULT'
  | 'GET_SETTINGS'
  | 'SETTINGS_RESULT'
  | 'PLAYBACK_CONTROL'
  | 'PLAYBACK_STATE'
  | 'ERROR';

/**
 * Base message structure
 */
export interface BaseMessage {
  type: MessageType;
  timestamp: number;
}

/**
 * Request dialog extraction from LLM
 */
export interface ExtractDialogMessage extends BaseMessage {
  type: 'EXTRACT_DIALOG';
  payload: {
    panelId: string;
    imageData?: string; // Base64 encoded (optional if imageUrl provided)
    imageUrl?: string; // URL to fetch (background will fetch to bypass CORS)
    context?: string; // Previous dialog for context
  };
}

/**
 * Dialog extraction result
 */
export interface ExtractDialogResultMessage extends BaseMessage {
  type: 'EXTRACT_DIALOG_RESULT';
  payload: {
    panelId: string;
    extraction: DialogExtraction;
    cached: boolean;
  };
}

/**
 * Request settings
 */
export interface GetSettingsMessage extends BaseMessage {
  type: 'GET_SETTINGS';
}

/**
 * Settings result
 */
export interface SettingsResultMessage extends BaseMessage {
  type: 'SETTINGS_RESULT';
  payload: {
    apiKey: string | null;
    model: string;
    voicePreferences: Record<string, unknown>;
  };
}

/**
 * Playback control commands
 */
export type PlaybackCommand = 'play' | 'pause' | 'stop' | 'next' | 'previous';

export interface PlaybackControlMessage extends BaseMessage {
  type: 'PLAYBACK_CONTROL';
  payload: {
    command: PlaybackCommand;
  };
}

/**
 * Playback state
 */
export type PlaybackState = 'idle' | 'playing' | 'paused' | 'loading' | 'error';

export interface PlaybackStateMessage extends BaseMessage {
  type: 'PLAYBACK_STATE';
  payload: {
    state: PlaybackState;
    currentPanel?: PanelInfo;
    currentDialogIndex?: number;
    totalDialogs?: number;
    currentSpeaker?: string;
  };
}

/**
 * Error message
 */
export interface ErrorMessage extends BaseMessage {
  type: 'ERROR';
  payload: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Union of all message types
 */
export type ExtensionMessage =
  | ExtractDialogMessage
  | ExtractDialogResultMessage
  | GetSettingsMessage
  | SettingsResultMessage
  | PlaybackControlMessage
  | PlaybackStateMessage
  | ErrorMessage;

/**
 * Helper to create a message with timestamp
 */
export function createMessage<T extends ExtensionMessage>(
  message: Omit<T, 'timestamp'>
): T {
  return {
    ...message,
    timestamp: Date.now(),
  } as T;
}

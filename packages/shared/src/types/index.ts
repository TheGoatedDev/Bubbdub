// Panel types
export type {
  Platform,
  BoundingBox,
  PanelInfo,
  PanelDetectionResult,
  PanelDetectorConfig,
} from './panel';

// Dialog types
export type {
  Emotion,
  DialogLine,
  Character,
  DialogExtraction,
  ProcessedDialog,
} from './dialog';

// Voice types
export type {
  AvailableVoice,
  VoiceAssignment,
  TTSOptions,
  TTSStatus,
} from './voice';

// Message types
export type {
  MessageType,
  BaseMessage,
  ExtractDialogMessage,
  ExtractDialogResultMessage,
  GetSettingsMessage,
  SettingsResultMessage,
  PlaybackCommand,
  PlaybackControlMessage,
  PlaybackState,
  PlaybackStateMessage,
  ErrorMessage,
  ExtensionMessage,
} from './messages';

export { createMessage } from './messages';

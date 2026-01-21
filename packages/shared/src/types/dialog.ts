import type { VoiceAssignment } from './voice';

/**
 * Emotion types for dialog lines
 */
export type Emotion =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'fearful'
  | 'excited';

/**
 * A single line of dialog extracted from a panel
 */
export interface DialogLine {
  /** The actual text content */
  text: string;
  /** Character name if identified */
  speaker?: string;
  /** Visual description of the speaker (useful for voice assignment) */
  speakerDescription?: string;
  /** Detected emotion for TTS modulation */
  emotion?: Emotion;
  /** Reading order (0-indexed) */
  order: number;
}

/**
 * A character identified in the manga/manhwa
 */
export interface Character {
  /** Character name or identifier */
  name: string;
  /** Visual/contextual description */
  description: string;
  /** Suggested voice type for TTS */
  suggestedVoiceType?: VoiceType;
}

/**
 * Voice type categories for TTS assignment
 */
export type VoiceType =
  | 'male-deep'
  | 'male-medium'
  | 'male-high'
  | 'female-deep'
  | 'female-medium'
  | 'female-high'
  | 'child'
  | 'elderly';

/**
 * Result of dialog extraction from a panel
 */
export interface DialogExtraction {
  /** All dialog lines in reading order */
  dialogLines: DialogLine[];
  /** Characters identified in this panel */
  characters?: Character[];
}

/**
 * Processed dialog ready for playback
 */
export interface ProcessedDialog {
  /** Unique ID for this dialog instance */
  id: string;
  /** The dialog line */
  line: DialogLine;
  /** Assigned voice for playback */
  voice: VoiceAssignment;
  /** Audio duration estimate in ms */
  estimatedDuration?: number;
}

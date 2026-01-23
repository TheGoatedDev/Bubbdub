/**
 * A Web Speech API voice with metadata
 */
export interface AvailableVoice {
  /** Voice name (from SpeechSynthesisVoice) */
  name: string;
  /** BCP 47 language tag */
  lang: string;
  /** Whether this is a local voice */
  localService: boolean;
  /** Whether this is the default voice */
  default: boolean;
  /** Voice URI identifier */
  voiceURI: string;
}

/**
 * Assignment of a voice to a character
 */
export interface VoiceAssignment {
  /** Character name/identifier */
  characterName: string;
  /** Assigned voice */
  voice: AvailableVoice;
  /** Speech rate (0.1 - 10, default 1) */
  rate: number;
  /** Pitch (0 - 2, default 1) */
  pitch: number;
  /** Volume (0 - 1, default 1) */
  volume: number;
}

/**
 * TTS playback options
 */
export interface TTSOptions {
  /** Speech rate multiplier */
  rate?: number;
  /** Pitch adjustment */
  pitch?: number;
  /** Volume level */
  volume?: number;
  /** Language override */
  lang?: string;
}

/**
 * TTS engine status
 */
export type TTSStatus = 'idle' | 'speaking' | 'paused' | 'error';

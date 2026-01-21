import type { TTSOptions, TTSStatus, VoiceAssignment } from '../types/voice';
import type { DialogLine, Emotion } from '../types/dialog';

/**
 * Event callbacks for TTS engine
 */
export interface TTSEngineCallbacks {
  onStart?: (text: string) => void;
  onEnd?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onError?: (error: Error) => void;
  onBoundary?: (charIndex: number, charLength: number) => void;
}

/**
 * Web Speech API TTS engine wrapper
 */
export class TTSEngine {
  private status: TTSStatus = 'idle';
  private callbacks: TTSEngineCallbacks = {};
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor(callbacks?: TTSEngineCallbacks) {
    if (callbacks) {
      this.callbacks = callbacks;
    }
  }

  /**
   * Get current engine status
   */
  getStatus(): TTSStatus {
    return this.status;
  }

  /**
   * Set event callbacks
   */
  setCallbacks(callbacks: TTSEngineCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  /**
   * Speak dialog with assigned voice
   */
  speak(dialog: DialogLine, assignment: VoiceAssignment): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.status === 'speaking') {
        this.stop();
      }

      const utterance = new SpeechSynthesisUtterance(dialog.text);

      // Find the actual SpeechSynthesisVoice
      const voices = speechSynthesis.getVoices();
      const voice = voices.find(
        (v) => v.voiceURI === assignment.voice.voiceURI
      );
      if (voice) {
        utterance.voice = voice;
      }

      // Apply voice settings
      utterance.rate = this.adjustRateForEmotion(
        assignment.rate,
        dialog.emotion
      );
      utterance.pitch = this.adjustPitchForEmotion(
        assignment.pitch,
        dialog.emotion
      );
      utterance.volume = assignment.volume;
      utterance.lang = assignment.voice.lang;

      // Set up event handlers
      utterance.onstart = () => {
        this.status = 'speaking';
        this.callbacks.onStart?.(dialog.text);
      };

      utterance.onend = () => {
        this.status = 'idle';
        this.currentUtterance = null;
        this.callbacks.onEnd?.();
        resolve();
      };

      utterance.onerror = (event) => {
        this.status = 'error';
        this.currentUtterance = null;
        const error = new Error(`TTS Error: ${event.error}`);
        this.callbacks.onError?.(error);
        reject(error);
      };

      utterance.onpause = () => {
        this.status = 'paused';
        this.callbacks.onPause?.();
      };

      utterance.onresume = () => {
        this.status = 'speaking';
        this.callbacks.onResume?.();
      };

      utterance.onboundary = (event) => {
        this.callbacks.onBoundary?.(event.charIndex, event.charLength || 1);
      };

      this.currentUtterance = utterance;
      speechSynthesis.speak(utterance);
    });
  }

  /**
   * Speak raw text with options
   */
  speakText(text: string, options?: TTSOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.status === 'speaking') {
        this.stop();
      }

      const utterance = new SpeechSynthesisUtterance(text);

      if (options?.rate) utterance.rate = options.rate;
      if (options?.pitch) utterance.pitch = options.pitch;
      if (options?.volume) utterance.volume = options.volume;
      if (options?.lang) utterance.lang = options.lang;

      utterance.onend = () => {
        this.status = 'idle';
        this.currentUtterance = null;
        resolve();
      };

      utterance.onerror = (event) => {
        this.status = 'error';
        this.currentUtterance = null;
        reject(new Error(`TTS Error: ${event.error}`));
      };

      this.currentUtterance = utterance;
      speechSynthesis.speak(utterance);
    });
  }

  /**
   * Pause current speech
   */
  pause(): void {
    if (this.status === 'speaking') {
      speechSynthesis.pause();
    }
  }

  /**
   * Resume paused speech
   */
  resume(): void {
    if (this.status === 'paused') {
      speechSynthesis.resume();
    }
  }

  /**
   * Stop current speech
   */
  stop(): void {
    speechSynthesis.cancel();
    this.status = 'idle';
    this.currentUtterance = null;
  }

  /**
   * Check if the engine is currently speaking
   */
  isSpeaking(): boolean {
    return this.status === 'speaking';
  }

  /**
   * Check if the engine is paused
   */
  isPaused(): boolean {
    return this.status === 'paused';
  }

  /**
   * Get the current utterance (if any)
   */
  getCurrentUtterance(): SpeechSynthesisUtterance | null {
    return this.currentUtterance;
  }

  /**
   * Adjust speech rate based on emotion
   */
  private adjustRateForEmotion(baseRate: number, emotion?: Emotion): number {
    const multipliers: Record<Emotion, number> = {
      neutral: 1.0,
      happy: 1.1,
      sad: 0.85,
      angry: 1.15,
      surprised: 1.2,
      fearful: 1.1,
      excited: 1.25,
    };

    const multiplier = emotion ? multipliers[emotion] : 1.0;
    return Math.min(Math.max(baseRate * multiplier, 0.1), 10);
  }

  /**
   * Adjust pitch based on emotion
   */
  private adjustPitchForEmotion(basePitch: number, emotion?: Emotion): number {
    const adjustments: Record<Emotion, number> = {
      neutral: 0,
      happy: 0.1,
      sad: -0.15,
      angry: -0.1,
      surprised: 0.2,
      fearful: 0.15,
      excited: 0.15,
    };

    const adjustment = emotion ? adjustments[emotion] : 0;
    return Math.min(Math.max(basePitch + adjustment, 0), 2);
  }

  /**
   * Estimate speech duration in milliseconds
   */
  estimateDuration(text: string, rate: number = 1.0): number {
    // Average speaking rate is ~150 words per minute
    // ~4.5 characters per word average
    const wordsPerMinute = 150 * rate;
    const charsPerMinute = wordsPerMinute * 4.5;
    const minutes = text.length / charsPerMinute;
    return Math.round(minutes * 60 * 1000);
  }
}

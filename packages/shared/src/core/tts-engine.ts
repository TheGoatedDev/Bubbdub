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
  private hasWarmedUp = false;

  constructor(callbacks?: TTSEngineCallbacks) {
    if (callbacks) {
      this.callbacks = callbacks;
    }
  }

  /**
   * Warm up Chrome TTS to avoid first-utterance issues
   * Chrome sometimes fails to play the first utterance without a warmup
   *
   * IMPORTANT: We let the warmup utterance complete naturally instead of
   * calling cancel() mid-initialization, which corrupts Chrome's TTS state.
   */
  async warmup(): Promise<void> {
    if (this.hasWarmedUp) {
      console.log('[TTSEngine] Already warmed up, skipping');
      return;
    }

    console.log('[TTSEngine] Warming up TTS...');

    // Ensure voices are loaded
    let voices = speechSynthesis.getVoices();
    if (voices.length === 0) {
      console.log('[TTSEngine] Waiting for voices to load...');
      await new Promise<void>((resolve) => {
        let resolved = false;
        const handler = () => {
          if (resolved) return;
          resolved = true;
          speechSynthesis.removeEventListener('voiceschanged', handler);
          resolve();
        };
        speechSynthesis.addEventListener('voiceschanged', handler);
        // Also timeout in case voices are already loaded
        setTimeout(() => {
          if (resolved) return;
          resolved = true;
          speechSynthesis.removeEventListener('voiceschanged', handler);
          resolve();
        }, 100);
      });
      voices = speechSynthesis.getVoices();
    }

    console.log(`[TTSEngine] ${voices.length} voices available after warmup wait`);

    // Speak a minimal utterance to warm up Chrome's TTS engine
    // Use a single space (not empty string) as Chrome may skip empty text
    // Let it complete naturally - DO NOT call cancel() mid-initialization
    // as this corrupts Chrome's internal TTS state and causes the first
    // real utterance to be silently dropped
    const warmupUtterance = new SpeechSynthesisUtterance(' ');
    warmupUtterance.volume = 0;

    await new Promise<void>((resolve) => {
      let finished = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };

      // Let utterance complete naturally via event handlers
      warmupUtterance.onend = () => {
        console.log('[TTSEngine] Warmup utterance completed');
        finish();
      };

      warmupUtterance.onerror = (event) => {
        // Even errors mean Chrome has initialized (just failed this utterance)
        console.log('[TTSEngine] Warmup utterance error:', event.error);
        finish();
      };

      speechSynthesis.speak(warmupUtterance);

      // Fallback timeout in case events don't fire
      setTimeout(() => {
        if (!finished) {
          console.log('[TTSEngine] Warmup timeout - proceeding anyway');
        }
        finish();
      }, 500);
    });

    // Extra stabilization delay for Chrome to fully initialize
    await new Promise<void>((resolve) => setTimeout(resolve, 100));

    this.hasWarmedUp = true;
    console.log('[TTSEngine] Warmup complete');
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
    console.log('[TTSEngine] speak() called, text:', dialog.text.substring(0, 30) + '...', 'status:', this.status);
    console.log('[TTSEngine] Looking for voice URI:', assignment.voice.voiceURI || '(empty - will use browser default)');

    return new Promise((resolve, reject) => {
      // Handle empty or whitespace-only text
      if (!dialog.text || dialog.text.trim() === '') {
        console.log('[TTSEngine] Empty text, skipping speech');
        this.callbacks.onEnd?.();
        resolve();
        return;
      }

      if (this.status === 'speaking') {
        console.log('[TTSEngine] Already speaking, stopping first');
        this.stop();
      }

      const utterance = new SpeechSynthesisUtterance(dialog.text);

      // Find the actual SpeechSynthesisVoice
      let voices = speechSynthesis.getVoices();
      console.log(`[TTSEngine] ${voices.length} voices available`);

      // Defensive check: if voices became empty, try to reload them
      if (voices.length === 0) {
        console.warn('[TTSEngine] No voices found, attempting to reload...');
        // Trigger voice loading by accessing getVoices again after a brief delay
        // This can happen if the browser unloaded voices
        voices = speechSynthesis.getVoices();
        if (voices.length === 0) {
          console.error('[TTSEngine] Still no voices after reload attempt');
          const error = new Error('TTS Error: No voices available');
          this.callbacks.onError?.(error);
          reject(error);
          return;
        }
      }

      let voice: SpeechSynthesisVoice | undefined;

      // Only search if we have a non-empty voiceURI
      if (assignment.voice.voiceURI) {
        voice = voices.find((v) => v.voiceURI === assignment.voice.voiceURI);
      }

      if (voice) {
        utterance.voice = voice;
        console.log(`[TTSEngine] Using matched voice: "${voice.name}"`);
      } else {
        // Voice URI not found or empty - fall back to browser default
        console.warn(
          `[TTSEngine] Voice "${assignment.voice.voiceURI}" not found, using browser default`
        );
        const defaultVoice = voices.find((v) => v.default) || voices[0];
        if (defaultVoice) {
          utterance.voice = defaultVoice;
          console.log(`[TTSEngine] Fallback to: "${defaultVoice.name}"`);
        } else {
          console.error('[TTSEngine] No voices available! Rejecting.');
          const error = new Error('TTS Error: No voices available');
          this.callbacks.onError?.(error);
          reject(error);
          return;
        }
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
        console.log('[TTSEngine] onstart fired');
        this.status = 'speaking';
        this.callbacks.onStart?.(dialog.text);
      };

      utterance.onend = () => {
        console.log('[TTSEngine] onend fired');
        this.status = 'idle';
        this.currentUtterance = null;
        this.callbacks.onEnd?.();
        resolve();
      };

      utterance.onerror = (event) => {
        console.log('[TTSEngine] onerror fired:', event.error);
        this.currentUtterance = null;
        // "canceled" is expected when stop() is called - not an actual error
        if (event.error === 'canceled') {
          this.status = 'idle';
          resolve();
          return;
        }
        this.status = 'error';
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
      console.log('[TTSEngine] Calling speechSynthesis.speak(), pending:', speechSynthesis.pending, 'speaking:', speechSynthesis.speaking);
      speechSynthesis.speak(utterance);
      console.log('[TTSEngine] After speak(), pending:', speechSynthesis.pending, 'speaking:', speechSynthesis.speaking);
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
        this.currentUtterance = null;
        // "canceled" is expected when stop() is called - not an actual error
        if (event.error === 'canceled') {
          this.status = 'idle';
          resolve();
          return;
        }
        this.status = 'error';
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

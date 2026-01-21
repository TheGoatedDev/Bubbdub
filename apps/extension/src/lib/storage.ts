import type { VoicePreferences } from '@bubbdub/shared';

/**
 * Storage keys
 */
const KEYS = {
  API_KEY: 'bubbdub_api_key',
  MODEL: 'bubbdub_model',
  VOICE_PREFERENCES: 'bubbdub_voice_prefs',
  PLAYBACK_SETTINGS: 'bubbdub_playback',
} as const;

/**
 * Default model for dialog extraction (must support vision)
 */
export const DEFAULT_MODEL = 'mistralai/ministral-14b-2512';

/**
 * Playback settings
 */
export interface PlaybackSettings {
  autoPlay: boolean;
  volume: number;
  rate: number;
}

const DEFAULT_PLAYBACK: PlaybackSettings = {
  autoPlay: false,
  volume: 1.0,
  rate: 1.0,
};

/**
 * Storage wrapper for Chrome extension storage
 */
export const storage = {
  /**
   * Get API key
   */
  async getApiKey(): Promise<string | null> {
    const result = await chrome.storage.local.get(KEYS.API_KEY);
    return result[KEYS.API_KEY] || null;
  },

  /**
   * Set API key
   */
  async setApiKey(apiKey: string): Promise<void> {
    await chrome.storage.local.set({ [KEYS.API_KEY]: apiKey });
  },

  /**
   * Remove API key
   */
  async removeApiKey(): Promise<void> {
    await chrome.storage.local.remove(KEYS.API_KEY);
  },

  /**
   * Get model setting
   */
  async getModel(): Promise<string> {
    const result = await chrome.storage.local.get(KEYS.MODEL);
    return result[KEYS.MODEL] || DEFAULT_MODEL;
  },

  /**
   * Set model setting
   */
  async setModel(model: string): Promise<void> {
    await chrome.storage.local.set({ [KEYS.MODEL]: model });
  },

  /**
   * Get voice preferences for a series
   */
  async getVoicePreferences(seriesId: string): Promise<VoicePreferences | null> {
    const key = `${KEYS.VOICE_PREFERENCES}_${seriesId}`;
    const result = await chrome.storage.local.get(key);
    return result[key] || null;
  },

  /**
   * Set voice preferences for a series
   */
  async setVoicePreferences(preferences: VoicePreferences): Promise<void> {
    const key = `${KEYS.VOICE_PREFERENCES}_${preferences.seriesId}`;
    await chrome.storage.local.set({ [key]: preferences });
  },

  /**
   * Get playback settings
   */
  async getPlaybackSettings(): Promise<PlaybackSettings> {
    const result = await chrome.storage.local.get(KEYS.PLAYBACK_SETTINGS);
    return { ...DEFAULT_PLAYBACK, ...result[KEYS.PLAYBACK_SETTINGS] };
  },

  /**
   * Set playback settings
   */
  async setPlaybackSettings(settings: Partial<PlaybackSettings>): Promise<void> {
    const current = await this.getPlaybackSettings();
    await chrome.storage.local.set({
      [KEYS.PLAYBACK_SETTINGS]: { ...current, ...settings },
    });
  },

  /**
   * Check if API key is configured
   */
  async hasApiKey(): Promise<boolean> {
    const key = await this.getApiKey();
    return !!key && key.length > 0;
  },

  /**
   * Get all settings
   */
  async getAllSettings(): Promise<{
    apiKey: string | null;
    model: string;
    playback: PlaybackSettings;
  }> {
    const [apiKey, model, playback] = await Promise.all([
      this.getApiKey(),
      this.getModel(),
      this.getPlaybackSettings(),
    ]);
    return { apiKey, model, playback };
  },
};

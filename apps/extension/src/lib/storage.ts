/**
 * Storage keys
 */
const KEYS = {
  API_KEY: 'bubbdub_api_key',
  MODEL: 'bubbdub_model',
  SELECTED_VOICE: 'bubbdub_selected_voice',
  PLAYBACK_SETTINGS: 'bubbdub_playback',
} as const;

/**
 * Simple mutex for preventing concurrent storage operations on the same key
 */
const storageLocks = new Map<string, Promise<void>>();

async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  // Wait for any existing operation on this key to complete
  while (storageLocks.has(key)) {
    await storageLocks.get(key);
  }

  let resolve: () => void;
  const lockPromise = new Promise<void>((r) => {
    resolve = r;
  });
  storageLocks.set(key, lockPromise);

  try {
    return await fn();
  } finally {
    storageLocks.delete(key);
    resolve!();
  }
}

/**
 * Clamp a value to a range
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Validate and clamp playback settings to valid ranges
 */
function validatePlaybackSettings(settings: PlaybackSettings): PlaybackSettings {
  return {
    autoPlay: Boolean(settings.autoPlay),
    volume: clamp(settings.volume, 0, 1),
    rate: clamp(settings.rate, 0.1, 10),
  };
}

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
    try {
      const result = await chrome.storage.local.get(KEYS.API_KEY);
      return result[KEYS.API_KEY] || null;
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to get API key:', error);
      return null;
    }
  },

  /**
   * Set API key
   */
  async setApiKey(apiKey: string): Promise<void> {
    try {
      await chrome.storage.local.set({ [KEYS.API_KEY]: apiKey });
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to set API key:', error);
    }
  },

  /**
   * Remove API key
   */
  async removeApiKey(): Promise<void> {
    try {
      await chrome.storage.local.remove(KEYS.API_KEY);
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to remove API key:', error);
    }
  },

  /**
   * Get model setting
   */
  async getModel(): Promise<string> {
    try {
      const result = await chrome.storage.local.get(KEYS.MODEL);
      return result[KEYS.MODEL] || DEFAULT_MODEL;
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to get model:', error);
      return DEFAULT_MODEL;
    }
  },

  /**
   * Set model setting
   */
  async setModel(model: string): Promise<void> {
    try {
      await chrome.storage.local.set({ [KEYS.MODEL]: model });
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to set model:', error);
    }
  },

  /**
   * Get the user's selected voice URI
   */
  async getSelectedVoice(): Promise<string | null> {
    try {
      const result = await chrome.storage.local.get(KEYS.SELECTED_VOICE);
      return result[KEYS.SELECTED_VOICE] || null;
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to get selected voice:', error);
      return null;
    }
  },

  /**
   * Set the user's selected voice URI
   */
  async setSelectedVoice(voiceURI: string): Promise<void> {
    try {
      await chrome.storage.local.set({ [KEYS.SELECTED_VOICE]: voiceURI });
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to set selected voice:', error);
    }
  },

  /**
   * Get playback settings
   */
  async getPlaybackSettings(): Promise<PlaybackSettings> {
    try {
      const result = await chrome.storage.local.get(KEYS.PLAYBACK_SETTINGS);
      const merged = { ...DEFAULT_PLAYBACK, ...result[KEYS.PLAYBACK_SETTINGS] };
      return validatePlaybackSettings(merged);
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to get playback settings:', error);
      return { ...DEFAULT_PLAYBACK };
    }
  },

  /**
   * Set playback settings (uses mutex to prevent race conditions)
   */
  async setPlaybackSettings(settings: Partial<PlaybackSettings>): Promise<void> {
    try {
      await withLock(KEYS.PLAYBACK_SETTINGS, async () => {
        const result = await chrome.storage.local.get(KEYS.PLAYBACK_SETTINGS);
        const current = { ...DEFAULT_PLAYBACK, ...result[KEYS.PLAYBACK_SETTINGS] };
        const merged = { ...current, ...settings };
        const validated = validatePlaybackSettings(merged);
        await chrome.storage.local.set({
          [KEYS.PLAYBACK_SETTINGS]: validated,
        });
      });
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to set playback settings:', error);
    }
  },

  /**
   * Check if API key is configured
   */
  async hasApiKey(): Promise<boolean> {
    try {
      const key = await this.getApiKey();
      return !!key && key.length > 0;
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to check API key:', error);
      return false;
    }
  },

  /**
   * Get all settings
   */
  async getAllSettings(): Promise<{
    apiKey: string | null;
    model: string;
    playback: PlaybackSettings;
  }> {
    try {
      const [apiKey, model, playback] = await Promise.all([
        this.getApiKey(),
        this.getModel(),
        this.getPlaybackSettings(),
      ]);
      return { apiKey, model, playback };
    } catch (error) {
      console.error('[Bubbdub Storage] Failed to get all settings:', error);
      return {
        apiKey: null,
        model: DEFAULT_MODEL,
        playback: { ...DEFAULT_PLAYBACK },
      };
    }
  },
};

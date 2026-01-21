import type {
  AvailableVoice,
  VoiceAssignment,
  VoicePreferences,
  VoiceType,
} from '../types/voice';
import type { Character } from '../types/dialog';

/**
 * Manages voice assignment for characters
 */
export class VoiceManager {
  private availableVoices: AvailableVoice[] = [];
  private assignments: Map<string, VoiceAssignment> = new Map();
  private seriesId: string | null = null;

  /**
   * Initialize with available Web Speech API voices
   */
  async initialize(): Promise<void> {
    // Web Speech API voices may load asynchronously
    const voices = await this.loadVoices();
    this.availableVoices = this.categorizeVoices(voices);
  }

  /**
   * Load voices from Web Speech API with retry
   */
  private loadVoices(): Promise<SpeechSynthesisVoice[]> {
    return new Promise((resolve) => {
      const voices = speechSynthesis.getVoices();
      if (voices.length > 0) {
        resolve(voices);
        return;
      }

      // Voices may not be loaded yet, wait for the event
      speechSynthesis.onvoiceschanged = () => {
        resolve(speechSynthesis.getVoices());
      };

      // Fallback timeout
      setTimeout(() => {
        resolve(speechSynthesis.getVoices());
      }, 1000);
    });
  }

  /**
   * Categorize voices by type based on name heuristics
   */
  private categorizeVoices(
    voices: SpeechSynthesisVoice[]
  ): AvailableVoice[] {
    return voices
      .filter((v) => v.lang.startsWith('en')) // English voices only for now
      .map((voice) => ({
        name: voice.name,
        lang: voice.lang,
        localService: voice.localService,
        default: voice.default,
        voiceURI: voice.voiceURI,
        voiceType: this.inferVoiceType(voice.name),
      }));
  }

  /**
   * Infer voice type from voice name
   */
  private inferVoiceType(name: string): VoiceType | undefined {
    const lower = name.toLowerCase();

    // Check for gender indicators
    const isFemale =
      lower.includes('female') ||
      lower.includes('woman') ||
      lower.includes('samantha') ||
      lower.includes('victoria') ||
      lower.includes('karen') ||
      lower.includes('moira') ||
      lower.includes('fiona') ||
      lower.includes('tessa');

    const isMale =
      lower.includes('male') ||
      lower.includes('man') ||
      lower.includes('daniel') ||
      lower.includes('alex') ||
      lower.includes('tom') ||
      lower.includes('oliver') ||
      lower.includes('james');

    // Check for age/pitch indicators
    if (lower.includes('child') || lower.includes('junior')) {
      return 'child';
    }

    if (isFemale) {
      if (lower.includes('deep') || lower.includes('low')) return 'female-deep';
      if (lower.includes('high')) return 'female-high';
      return 'female-medium';
    }

    if (isMale) {
      if (lower.includes('deep') || lower.includes('low')) return 'male-deep';
      if (lower.includes('high')) return 'male-high';
      return 'male-medium';
    }

    return undefined;
  }

  /**
   * Set the current series for voice persistence
   */
  setSeriesId(seriesId: string): void {
    this.seriesId = seriesId;
  }

  /**
   * Load saved voice preferences for a series
   */
  loadPreferences(preferences: VoicePreferences): void {
    this.seriesId = preferences.seriesId;
    this.assignments.clear();
    for (const [name, assignment] of Object.entries(preferences.assignments)) {
      this.assignments.set(name, assignment);
    }
  }

  /**
   * Get current preferences for saving
   */
  getPreferences(): VoicePreferences | null {
    if (!this.seriesId) return null;

    return {
      seriesId: this.seriesId,
      assignments: Object.fromEntries(this.assignments),
      updatedAt: Date.now(),
    };
  }

  /**
   * Get or create a voice assignment for a character
   */
  getVoiceForCharacter(
    characterName: string,
    character?: Character
  ): VoiceAssignment {
    // Check existing assignment
    const existing = this.assignments.get(characterName);
    if (existing) {
      return existing;
    }

    // Auto-assign a voice
    const assignment = this.autoAssignVoice(characterName, character);
    this.assignments.set(characterName, assignment);
    return assignment;
  }

  /**
   * Auto-assign a voice based on character info
   */
  private autoAssignVoice(
    characterName: string,
    character?: Character
  ): VoiceAssignment {
    const targetType = character?.suggestedVoiceType;

    // Find a matching voice, or pick from available
    let voice = this.findVoiceByType(targetType);

    // If no match, rotate through available voices to add variety
    if (!voice) {
      const usedVoices = new Set(
        Array.from(this.assignments.values()).map((a) => a.voice.voiceURI)
      );
      voice =
        this.availableVoices.find((v) => !usedVoices.has(v.voiceURI)) ||
        this.availableVoices[0];
    }

    // Default voice settings
    const isNarrator =
      characterName.toLowerCase() === 'narrator' ||
      characterName.toLowerCase() === 'narration';

    return {
      characterName,
      voice: voice || this.getDefaultVoice(),
      rate: isNarrator ? 0.9 : 1.0,
      pitch: 1.0,
      volume: 1.0,
    };
  }

  /**
   * Find a voice matching the target type
   */
  private findVoiceByType(type?: VoiceType): AvailableVoice | undefined {
    if (!type) return undefined;
    return this.availableVoices.find((v) => v.voiceType === type);
  }

  /**
   * Get a default voice
   */
  private getDefaultVoice(): AvailableVoice {
    const defaultVoice = this.availableVoices.find((v) => v.default);
    return (
      defaultVoice ||
      this.availableVoices[0] || {
        name: 'Default',
        lang: 'en-US',
        localService: true,
        default: true,
        voiceURI: 'default',
      }
    );
  }

  /**
   * Manually set a voice assignment
   */
  setVoiceAssignment(assignment: VoiceAssignment): void {
    this.assignments.set(assignment.characterName, assignment);
  }

  /**
   * Get all current assignments
   */
  getAllAssignments(): VoiceAssignment[] {
    return Array.from(this.assignments.values());
  }

  /**
   * Get all available voices
   */
  getAvailableVoices(): AvailableVoice[] {
    return this.availableVoices;
  }

  /**
   * Clear all assignments
   */
  clear(): void {
    this.assignments.clear();
    this.seriesId = null;
  }
}

import type { DialogExtraction, DialogLine, Character } from '../types/dialog';
import type { PanelInfo } from '../types/panel';
import {
  parseDialogExtraction,
  safeParseDialogExtraction,
} from '../schemas/dialog.schema';

/**
 * Result of parsing LLM response
 */
export interface ParseResult {
  success: boolean;
  extraction?: DialogExtraction;
  error?: string;
}

/**
 * Context for dialog extraction
 */
export interface ExtractionContext {
  /** Previous panel's dialog for context */
  previousDialog?: DialogLine[];
  /** Known characters so far */
  knownCharacters?: Character[];
  /** Series/chapter info */
  seriesInfo?: {
    title?: string;
    genre?: string;
  };
}

/**
 * Parses and processes dialog from LLM responses
 */
export class DialogParser {
  private characterCache: Map<string, Character> = new Map();
  private panelExtractions: Map<number, DialogExtraction> = new Map();

  /**
   * Parse raw LLM response into typed dialog extraction
   */
  parse(response: unknown): ParseResult {
    try {
      const extraction = parseDialogExtraction(response);
      this.updateCharacterCache(extraction.characters);
      return { success: true, extraction };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown parse error',
      };
    }
  }

  /**
   * Safe parse that won't throw
   */
  safeParse(response: unknown): DialogExtraction | null {
    const extraction = safeParseDialogExtraction(response);
    if (extraction) {
      this.updateCharacterCache(extraction.characters);
    }
    return extraction;
  }

  /**
   * Parse JSON string response
   */
  parseJSON(jsonString: string): ParseResult {
    try {
      const data = JSON.parse(jsonString);
      return this.parse(data);
    } catch (error) {
      return {
        success: false,
        error: `Invalid JSON: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  /**
   * Extract dialog from panel with context
   */
  processPanel(
    _panel: PanelInfo,
    rawExtraction: unknown,
    _context?: ExtractionContext
  ): DialogExtraction | null {
    const result = this.safeParse(rawExtraction);
    if (!result) return null;

    // Sort dialog lines by order
    result.dialogLines.sort((a, b) => a.order - b.order);

    // Enrich with cached character info
    result.dialogLines = result.dialogLines.map((line) => {
      if (line.speaker) {
        const cached = this.characterCache.get(line.speaker);
        if (cached && !line.speakerDescription) {
          line.speakerDescription = cached.description;
        }
      }
      return line;
    });

    return result;
  }

  /**
   * Update character cache with new characters
   */
  private updateCharacterCache(characters?: Character[]): void {
    if (!characters) return;
    for (const char of characters) {
      this.characterCache.set(char.name, char);
    }
  }

  /**
   * Get all known characters
   */
  getKnownCharacters(): Character[] {
    return Array.from(this.characterCache.values());
  }

  /**
   * Get a specific character
   */
  getCharacter(name: string): Character | undefined {
    return this.characterCache.get(name);
  }

  /**
   * Clear character cache
   */
  clearCache(): void {
    this.characterCache.clear();
  }

  /**
   * Store extraction for a panel
   */
  storeExtraction(panelIndex: number, extraction: DialogExtraction): void {
    this.panelExtractions.set(panelIndex, extraction);
  }

  /**
   * Get all stored panel extractions
   */
  getPanelExtractions(): Map<number, DialogExtraction> {
    return this.panelExtractions;
  }

  /**
   * Merge dialog extractions (for multi-panel processing)
   */
  mergeExtractions(extractions: DialogExtraction[]): DialogExtraction {
    const allLines: DialogLine[] = [];
    const allCharacters: Map<string, Character> = new Map();

    let orderOffset = 0;
    for (const extraction of extractions) {
      for (const line of extraction.dialogLines) {
        allLines.push({
          ...line,
          order: line.order + orderOffset,
        });
      }
      orderOffset += extraction.dialogLines.length;

      if (extraction.characters) {
        for (const char of extraction.characters) {
          allCharacters.set(char.name, char);
        }
      }
    }

    return {
      dialogLines: allLines,
      characters: Array.from(allCharacters.values()),
    };
  }

  /**
   * Check if extraction has any dialog
   */
  hasDialog(extraction: DialogExtraction): boolean {
    return extraction.dialogLines.length > 0;
  }

  /**
   * Get unique speakers from extraction
   */
  getSpeakers(extraction: DialogExtraction): string[] {
    const speakers = new Set<string>();
    for (const line of extraction.dialogLines) {
      if (line.speaker) {
        speakers.add(line.speaker);
      }
    }
    return Array.from(speakers);
  }

  /**
   * Clear all stored extractions
   */
  clearExtractions(): void {
    this.panelExtractions.clear();
  }
}

import { z } from 'zod';

/**
 * Emotion schema for dialog lines
 */
export const EmotionSchema = z.enum([
  'neutral',
  'happy',
  'sad',
  'angry',
  'surprised',
  'fearful',
  'excited',
]);

/**
 * Helper to transform empty/whitespace strings to undefined
 */
const nonEmptyStringOrUndefined = z
  .string()
  .optional()
  .transform((val) => {
    if (!val) return undefined;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

/**
 * Schema for a single dialog line extracted from a panel
 */
export const DialogLineSchema = z.object({
  /** The actual text content of the dialog */
  text: z.string().min(1).describe('The dialog text content'),
  /** Character name if identified (use "Narrator" for narration boxes) */
  speaker: nonEmptyStringOrUndefined.describe('Character name or "Narrator"'),
  /** Visual description of the speaker for display purposes */
  speakerDescription: nonEmptyStringOrUndefined.describe(
    'Brief visual description of the speaker'
  ),
  /** Detected emotion from context/visual cues */
  emotion: EmotionSchema.optional()
    .default('neutral')
    .describe('Emotional tone of the dialog'),
  /** Reading order within the panel (0-indexed, top-to-bottom, right-to-left for manga) */
  order: z.number().int().min(0).describe('Reading order index'),
});

/**
 * Schema for a character identified in the manga/manhwa
 * Simplified - only name and description needed
 */
export const CharacterSchema = z.object({
  /** Character name or identifier */
  name: z.string().min(1).describe('Character name'),
  /** Visual/contextual description */
  description: z.string().min(1).describe('Visual description of the character'),
});

/**
 * Schema for the complete dialog extraction response from LLM
 */
export const DialogExtractionSchema = z
  .object({
    /** All dialog lines in reading order */
    dialogLines: z
      .array(DialogLineSchema)
      .describe('Array of dialog lines in reading order'),
    /** Characters identified in this panel */
    characters: z
      .array(CharacterSchema)
      .optional()
      .describe('Characters identified in this panel'),
  })
  .refine(
    (data) => {
      if (!data.characters) return true;
      const names = data.characters.map((c) => c.name.toLowerCase());
      return new Set(names).size === names.length;
    },
    {
      message: 'Character names must be unique (case-insensitive)',
      path: ['characters'],
    }
  );

/**
 * Type exports inferred from schemas
 */
export type DialogLineInput = z.input<typeof DialogLineSchema>;
export type DialogLineOutput = z.output<typeof DialogLineSchema>;
export type CharacterInput = z.input<typeof CharacterSchema>;
export type CharacterOutput = z.output<typeof CharacterSchema>;
export type DialogExtractionInput = z.input<typeof DialogExtractionSchema>;
export type DialogExtractionOutput = z.output<typeof DialogExtractionSchema>;

/**
 * Validate and parse dialog extraction response
 */
export function parseDialogExtraction(data: unknown): DialogExtractionOutput {
  return DialogExtractionSchema.parse(data);
}

/**
 * Safely parse dialog extraction, returning null on failure
 */
export function safeParseDialogExtraction(
  data: unknown
): DialogExtractionOutput | null {
  const result = DialogExtractionSchema.safeParse(data);
  return result.success ? result.data : null;
}

import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { generateObject } from 'ai';
import { DialogExtractionSchema } from '@bubbdub/shared';
import type { DialogExtraction } from '@bubbdub/shared';
import { storage, DEFAULT_MODEL } from '../lib/storage';

/**
 * Dialog extraction cache
 */
const extractionCache = new Map<string, DialogExtraction>();

/**
 * Fetch image from URL and convert to data URL (bypasses CORS in service worker)
 * Note: declarativeNetRequest adds the Referer header automatically
 */
export async function fetchImageAsBase64(url: string): Promise<string> {
  console.log('[Bubbdub] Fetching image, full URL:', url);

  const response = await fetch(url);
  console.log('[Bubbdub] Fetch response status:', response.status, response.statusText);
  console.log('[Bubbdub] Content-Type:', response.headers.get('content-type'));

  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
  }

  const blob = await response.blob();
  console.log('[Bubbdub] Blob size:', blob.size, 'type:', blob.type);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      console.log('[Bubbdub] Data URL length:', result.length);
      resolve(result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * LLM service for dialog extraction
 */
export class LLMService {
  private openrouter: ReturnType<typeof createOpenRouter> | null = null;
  private model: string = DEFAULT_MODEL;

  /**
   * Initialize the service with API key
   */
  async initialize(): Promise<boolean> {
    const apiKey = await storage.getApiKey();
    if (!apiKey) {
      return false;
    }

    this.openrouter = createOpenRouter({ apiKey });
    this.model = await storage.getModel();
    return true;
  }

  /**
   * Check if service is ready
   */
  isReady(): boolean {
    return this.openrouter !== null;
  }

  /**
   * Extract dialog from a panel image
   */
  async extractDialog(
    panelId: string,
    imageData: string,
    context?: string
  ): Promise<{ extraction: DialogExtraction; cached: boolean }> {
    // Check cache first
    const cached = extractionCache.get(panelId);
    if (cached) {
      return { extraction: cached, cached: true };
    }

    if (!this.openrouter) {
      throw new Error('LLM service not initialized');
    }

    const prompt = this.buildPrompt(context);

    try {
      console.log('[Bubbdub] Calling LLM with model:', this.model);
      console.log('[Bubbdub] Image data length:', imageData.length);

      const { object } = await generateObject({
        model: this.openrouter(this.model),
        schema: DialogExtractionSchema,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              {
                type: 'image',
                image: imageData,
              },
            ],
          },
        ],
      });

      // Cache the result
      extractionCache.set(panelId, object);
      return { extraction: object, cached: false };
    } catch (error: unknown) {
      console.error('[Bubbdub] LLM API Error:', error);
      if (error && typeof error === 'object') {
        const err = error as Record<string, unknown>;
        console.error('[Bubbdub] Error details:', {
          message: err.message,
          cause: err.cause,
          data: err.data,
          status: err.status,
          statusCode: err.statusCode,
        });
      }
      throw error;
    }
  }

  /**
   * Build the extraction prompt
   */
  private buildPrompt(context?: string): string {
    let prompt = `You are analyzing a manga/manhwa panel to extract dialog for text-to-speech dubbing.

Analyze the image and extract ALL dialog text visible in speech bubbles, thought bubbles, and narration boxes.

For each piece of dialog, identify:
1. The exact text content
2. The speaker (character name if identifiable, or "Narrator" for narration boxes, or "Unknown" if unclear)
3. A brief visual description of the speaker (appearance, clothing, distinctive features)
4. The emotional tone based on context and visual cues
5. The reading order (top-to-bottom, right-to-left for manga style, top-to-bottom left-to-right for manhwa/webtoon style)

Also identify any NEW characters you see with:
- Their name (if shown or inferrable)
- A visual description
- Suggested voice type based on their appearance

IMPORTANT:
- Extract ALL visible text in dialog form
- Maintain proper reading order
- Distinguish between speech, thoughts, and narration
- If multiple speakers are in the same panel, identify each separately`;

    if (context) {
      prompt += `\n\nContext from previous dialog:\n${context}`;
    }

    return prompt;
  }

  /**
   * Clear cache for a specific panel
   */
  clearCache(panelId: string): void {
    extractionCache.delete(panelId);
  }

  /**
   * Clear all cache
   */
  clearAllCache(): void {
    extractionCache.clear();
  }

  /**
   * Update model setting
   */
  async updateModel(model: string): Promise<void> {
    this.model = model;
    await storage.setModel(model);
  }

  /**
   * Get current model
   */
  getModel(): string {
    return this.model;
  }
}

// Singleton instance
export const llmService = new LLMService();

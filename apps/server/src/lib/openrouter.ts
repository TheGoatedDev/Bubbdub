import { env, isAiConfigured } from '../env.js';
import type { DialogBox } from '../db/schema.js';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Model per PROJECT.md constraint - Mistral 14B via OpenRouter
// Note: For vision tasks, we may need a vision-capable model
// Using Claude 3.5 Sonnet for vision capability (can switch to Mistral vision model when available)
const MODEL = 'anthropic/claude-3-5-sonnet-20241022';
const MODEL_VERSION = 'claude-3.5-sonnet-20241022';

export { MODEL_VERSION };

interface OpenRouterResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

const EXTRACTION_PROMPT = `You are a manga/manhwa dialog extractor. Analyze this comic panel and extract all dialog text.

Return a JSON array of dialog boxes. Each dialog should have:
- "text": The exact dialog text as written
- "sequence": Reading order (1, 2, 3...) - top to bottom, right to left for manga, left to right for manhwa
- "type": One of "speech", "thought", "narration", "sfx", "whisper", "shout"

Dialog types:
- speech: Normal dialog bubbles
- thought: Cloud-shaped or wavy bubbles
- narration: Box-shaped text, often at panel edges
- sfx: Sound effects (onomatopoeia)
- whisper: Small text, often with dots or smaller bubble
- shout: Large/bold text, spiky bubbles

If there is no dialog in the panel, return an empty array: []

Return ONLY the JSON array, no explanation or markdown.`;

export async function extractDialogFromImage(
  imageBuffer: Buffer,
  mimeType: string = 'image/png'
): Promise<DialogBox[]> {
  if (!isAiConfigured()) {
    throw new Error('OpenRouter API key not configured. Set OPENROUTER_API_KEY environment variable.');
  }

  // Convert buffer to base64
  const base64Image = imageBuffer.toString('base64');
  const dataUrl = `data:${mimeType};base64,${base64Image}`;

  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.openrouterApiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://bubbdub.com',
      'X-Title': 'Bubbdub Manga Dubbing',
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: dataUrl,
              },
            },
            {
              type: 'text',
              text: EXTRACTION_PROMPT,
            },
          ],
        },
      ],
      max_tokens: 4096,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as OpenRouterResponse;

  if (!data.choices?.[0]?.message?.content) {
    throw new Error('OpenRouter returned empty response');
  }

  const content = data.choices[0].message.content.trim();

  // Parse JSON response
  try {
    // Handle potential markdown code blocks
    const jsonContent = content.replace(/^```json\n?/, '').replace(/\n?```$/, '');
    const dialogs = JSON.parse(jsonContent) as DialogBox[];

    // Validate structure
    if (!Array.isArray(dialogs)) {
      throw new Error('Response is not an array');
    }

    // Validate each dialog
    for (const dialog of dialogs) {
      if (typeof dialog.text !== 'string') {
        throw new Error('Dialog missing text field');
      }
      if (typeof dialog.sequence !== 'number') {
        throw new Error('Dialog missing sequence field');
      }
      if (!['speech', 'thought', 'narration', 'sfx', 'whisper', 'shout'].includes(dialog.type)) {
        throw new Error(`Invalid dialog type: ${dialog.type}`);
      }
    }

    return dialogs;
  } catch (parseError) {
    console.error('Failed to parse OpenRouter response:', content);
    throw new Error(`Failed to parse AI response: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`);
  }
}

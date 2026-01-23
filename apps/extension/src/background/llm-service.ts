import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateObject } from "ai";
import { DialogExtractionSchema } from "@bubbdub/shared";
import type { DialogExtraction } from "@bubbdub/shared";
import { storage, DEFAULT_MODEL } from "../lib/storage";

/**
 * LRU cache for dialog extractions with max size limit
 */
const CACHE_MAX_SIZE = 100;
const extractionCache = new Map<string, DialogExtraction>();

/**
 * LRU cache helper - moves accessed key to end (most recently used)
 * and evicts oldest entries when limit is reached
 */
function cacheSet(key: string, value: DialogExtraction): void {
	// Delete and re-add to move to end (most recently used)
	if (extractionCache.has(key)) {
		extractionCache.delete(key);
	}

	// Evict oldest entries if at capacity
	while (extractionCache.size >= CACHE_MAX_SIZE) {
		const oldestKey = extractionCache.keys().next().value;
		if (oldestKey !== undefined) {
			extractionCache.delete(oldestKey);
		}
	}

	extractionCache.set(key, value);
}

function cacheGet(key: string): DialogExtraction | undefined {
	const value = extractionCache.get(key);
	if (value !== undefined) {
		// Move to end (most recently used)
		extractionCache.delete(key);
		extractionCache.set(key, value);
	}
	return value;
}

/** Maximum blob size for base64 encoding (10MB) */
const MAX_BLOB_SIZE = 10 * 1024 * 1024;

/** Timeout for image fetch operations (30 seconds) */
const FETCH_TIMEOUT_MS = 30_000;

/** Timeout for LLM API calls (60 seconds) */
const LLM_TIMEOUT_MS = 60_000;

/**
 * Fetch image from URL and convert to data URL (bypasses CORS in service worker)
 * Note: declarativeNetRequest adds the Referer header automatically
 */
export async function fetchImageAsBase64(url: string): Promise<string> {
	console.log("[Bubbdub] Fetching image, full URL:", url);

	// Create AbortController for timeout
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

	let response: Response;
	try {
		response = await fetch(url, { signal: controller.signal });
	} catch (error) {
		clearTimeout(timeoutId);
		if (error instanceof Error && error.name === "AbortError") {
			throw new Error(
				`Image fetch timed out after ${FETCH_TIMEOUT_MS / 1000} seconds`,
			);
		}
		throw error;
	} finally {
		clearTimeout(timeoutId);
	}

	console.log(
		"[Bubbdub] Fetch response status:",
		response.status,
		response.statusText,
	);
	console.log("[Bubbdub] Content-Type:", response.headers.get("content-type"));

	if (!response.ok) {
		throw new Error(
			`Failed to fetch image: ${response.status} ${response.statusText}`,
		);
	}

	const blob = await response.blob();
	console.log("[Bubbdub] Blob size:", blob.size, "type:", blob.type);

	// Validate blob size before encoding
	if (blob.size > MAX_BLOB_SIZE) {
		throw new Error(
			`Image too large: ${(blob.size / 1024 / 1024).toFixed(2)}MB exceeds maximum of ${MAX_BLOB_SIZE / 1024 / 1024}MB`,
		);
	}

	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onloadend = () => {
			const result = reader.result;
			if (result === null || typeof result !== "string") {
				reject(new Error("FileReader returned null or non-string result"));
				return;
			}
			console.log("[Bubbdub] Data URL length:", result.length);
			resolve(result);
		};
		reader.onerror = () => {
			reject(new Error("FileReader failed to read blob as data URL"));
		};
		reader.readAsDataURL(blob);
	});
}

/**
 * LLM service for dialog extraction
 */
export class LLMService {
	private openrouter: ReturnType<typeof createOpenRouter> | null = null;
	private model: string = DEFAULT_MODEL;
	private isInitializing = false;
	private isInitialized = false;

	/**
	 * Initialize the service with API key
	 * Uses guards to prevent double initialization
	 */
	async initialize(): Promise<boolean> {
		// Already initialized - return immediately
		if (this.isInitialized) {
			return true;
		}

		// Currently initializing - wait and return result
		if (this.isInitializing) {
			// Wait for ongoing initialization to complete
			while (this.isInitializing) {
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
			return this.isInitialized;
		}

		this.isInitializing = true;

		try {
			const apiKey = await storage.getApiKey();
			if (!apiKey) {
				return false;
			}

			this.openrouter = createOpenRouter({
				apiKey,
				headers: { "X-Title": "Bubbdub" },
			});
			this.model = await storage.getModel();
			this.isInitialized = true;
			return true;
		} finally {
			this.isInitializing = false;
		}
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
		context?: string,
	): Promise<{ extraction: DialogExtraction; cached: boolean }> {
		// Check cache first (uses LRU access pattern)
		const cached = cacheGet(panelId);
		if (cached) {
			return { extraction: cached, cached: true };
		}

		if (!this.openrouter) {
			throw new Error("LLM service not initialized");
		}

		const prompt = this.buildPrompt(context);

		try {
			console.log("[Bubbdub] Calling LLM with model:", this.model);
			console.log("[Bubbdub] Image data length:", imageData.length);

			// Wrap LLM call in Promise.race with timeout
			const llmPromise = generateObject({
				model: this.openrouter(this.model),
				schema: DialogExtractionSchema,
				messages: [
					{
						role: "user",
						content: [
							{ type: "text", text: prompt },
							{
								type: "image",
								image: imageData,
							},
						],
					},
				],
			});

			// Create timeout with proper cleanup to prevent memory leak
			const timeoutState = { id: undefined as ReturnType<typeof setTimeout> | undefined };
			const timeoutPromise = new Promise<never>((_, reject) => {
				timeoutState.id = setTimeout(() => {
					reject(
						new Error(
							`LLM API call timed out after ${LLM_TIMEOUT_MS / 1000} seconds`,
						),
					);
				}, LLM_TIMEOUT_MS);
			});

			try {
				const { object } = await Promise.race([llmPromise, timeoutPromise]);
				if (timeoutState.id !== undefined) {
					clearTimeout(timeoutState.id); // Clear timeout on success
				}

				// Cache the result using LRU pattern
				cacheSet(panelId, object);
				return { extraction: object, cached: false };
			} catch (raceError) {
				if (timeoutState.id !== undefined) {
					clearTimeout(timeoutState.id); // Clear timeout on error too
				}
				throw raceError;
			}
		} catch (error: unknown) {
			console.error("[Bubbdub] LLM API Error:", error);
			if (error && typeof error === "object") {
				const err = error as Record<string, unknown>;
				console.error("[Bubbdub] Error details:", {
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
	 * Simplified to focus on dialog extraction only
	 */
	private buildPrompt(context?: string): string {
		let prompt = `You are analyzing a manga/manhwa panel to extract dialog for text-to-speech dubbing.

## Task
Analyze the image and extract ALL dialog text visible in speech bubbles, thought bubbles, and narration boxes.

## Dialog Extraction
For each piece of dialog, identify:
1. The exact text content
2. The speaker (character name if identifiable, or "Narrator" for narration boxes, or "Unknown" if unclear)
3. A brief visual description of the speaker (appearance, clothing, distinctive features)
4. The emotional tone based on context and visual cues
5. The reading order (top-to-bottom, right-to-left for manga style, top-to-bottom left-to-right for manhwa/webtoon style)

## Character Identification
For each character visible in the panel who speaks, provide:
- **name**: Their name if shown or inferrable (use descriptive names like "blonde girl" or "tall man" if actual name unknown)
- **description**: Visual description (hair color, clothing, distinctive features)

## Important Notes
- Extract ALL visible text in dialog form
- Maintain proper reading order
- Distinguish between speech, thoughts, and narration
- If multiple speakers are in the same panel, identify each separately
- Use consistent character names across your response
- If you see a character's name revealed (e.g., in a name card or dialog), use that as the primary name`;

		if (context) {
			prompt += `\n\n## Context from previous panels:\n${context}`;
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

/**
 * Singleton initialization promise to prevent double initialization
 * This is exported separately to avoid circular imports between index.ts and message-handler.ts
 */
let initializationPromise: Promise<boolean> | null = null;

/**
 * Ensure LLM service is initialized exactly once
 * Clears the cached promise on failure so initialization can be retried
 * (e.g., after user adds their API key)
 */
export async function ensureInitialized(): Promise<boolean> {
	if (initializationPromise) {
		return initializationPromise;
	}
	initializationPromise = llmService.initialize();
	const result = await initializationPromise;
	// Clear the promise if initialization failed so it can be retried
	if (!result) {
		initializationPromise = null;
	}
	return result;
}

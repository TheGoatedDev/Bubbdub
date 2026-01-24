import crypto from 'node:crypto';
import {
  checkBalanceForChapter,
  deductCredits,
  getChapterCost,
  InsufficientCreditsError,
  type ChapterMetadata,
} from './credits.js';
import {
  buildCacheKey,
  getCachedChapter,
  isChapterCached,
  storeChapterCache,
  type ChapterCacheResult,
} from './cache.js';
import { extractDialogFromImage, MODEL_VERSION } from './openrouter.js';
import type { DialogBox, PanelExtraction } from '../db/schema.js';

/**
 * Chapter identification for cache lookups
 */
export interface ChapterIdentifier {
  platform: 'webtoon' | 'tapas' | 'mangadex';
  series: string;
  chapter: string;
  sourceUrl: string;
}

/**
 * Panel data for extraction
 */
export interface PanelData {
  panelIndex: number;
  imageBuffer: Buffer;
  mimeType: string;
}

/**
 * Result of chapter extraction
 */
export interface ExtractionResult {
  success: boolean;
  cached: boolean;
  extractions: PanelExtraction[];
  creditsDeducted: number;
  newBalance: number;
}

/**
 * Extract dialog from a single panel image
 */
export async function extractPanelDialog(
  imageBuffer: Buffer,
  mimeType: string,
  panelIndex: number
): Promise<PanelExtraction> {
  // Generate image hash
  const imageHash = crypto
    .createHash('sha256')
    .update(imageBuffer)
    .digest('hex');

  // Call AI for extraction
  const dialogs = await extractDialogFromImage(imageBuffer, mimeType);

  return {
    panelIndex,
    imageHash,
    dialogs,
  };
}

/**
 * Process a complete chapter extraction
 *
 * This is the main entry point for chapter processing:
 * 1. Check cache first
 * 2. If not cached, extract all panels
 * 3. Store results in cache
 * 4. Deduct credits
 */
export async function processChapterExtraction(
  userId: string,
  chapter: ChapterIdentifier,
  panels: PanelData[]
): Promise<ExtractionResult> {
  const cacheKey = buildCacheKey(chapter.platform, chapter.series, chapter.chapter);

  // 1. Check if already cached
  const cached = await getCachedChapter(cacheKey);
  if (cached) {
    // Return cached results (credits deducted later by caller)
    return {
      success: true,
      cached: true,
      extractions: cached.extractions,
      creditsDeducted: 0,
      newBalance: 0, // Caller should check balance separately
    };
  }

  // 2. Pre-check balance before expensive extraction
  const cost = getChapterCost(false); // New chapter
  const balanceCheck = await checkBalanceForChapter(userId, false);

  if (!balanceCheck.hasEnough) {
    throw new InsufficientCreditsError(balanceCheck.balance, cost);
  }

  // 3. Extract all panels
  // Sort panels by index to ensure consistent order
  const sortedPanels = [...panels].sort((a, b) => a.panelIndex - b.panelIndex);

  const extractions: PanelExtraction[] = [];
  for (const panel of sortedPanels) {
    const extraction = await extractPanelDialog(
      panel.imageBuffer,
      panel.mimeType,
      panel.panelIndex
    );
    extractions.push(extraction);
  }

  // 4. Store in cache
  await storeChapterCache({
    cacheKey,
    extractions,
    createdBy: userId,
    modelVersion: MODEL_VERSION,
  });

  // 5. Deduct credits after successful extraction (post-deduct pattern)
  const metadata: ChapterMetadata = {
    mangaTitle: chapter.series,
    chapterNumber: chapter.chapter,
    platform: chapter.platform,
    sourceUrl: chapter.sourceUrl,
    cached: false,
  };

  const newBalance = await deductCredits(userId, cost, metadata);

  return {
    success: true,
    cached: false,
    extractions,
    creditsDeducted: cost,
    newBalance,
  };
}

/**
 * Get cached extraction results if available
 */
export async function getCachedExtractionResults(
  platform: string,
  series: string,
  chapter: string
): Promise<ChapterCacheResult | null> {
  const cacheKey = buildCacheKey(platform, series, chapter);
  return getCachedChapter(cacheKey);
}

/**
 * Check if a chapter is cached
 */
export async function checkChapterCached(
  platform: string,
  series: string,
  chapter: string
): Promise<boolean> {
  const cacheKey = buildCacheKey(platform, series, chapter);
  return isChapterCached(cacheKey);
}

// Re-export for convenience
export { InsufficientCreditsError };

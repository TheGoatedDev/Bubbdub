import {
  checkBalanceForChapter,
  deductCredits,
  getChapterCost,
  InsufficientCreditsError,
  type ChapterMetadata,
} from './credits.js';

/**
 * Chapter identification for cache lookups
 */
export interface ChapterIdentifier {
  platform: 'webtoon' | 'tapas' | 'mangadex';
  mangaTitle: string;
  chapterNumber: string;
  sourceUrl: string;
}

/**
 * Result of dubbing operation
 */
export interface DubResult {
  success: boolean;
  dialogs: string[];        // Extracted dialog text
  creditsDeducted: number;
  newBalance: number;
  cached: boolean;
}

/**
 * Stub for cache lookup (to be implemented in Phase 3)
 * Returns true if chapter has been previously extracted
 */
async function isChapterCached(_chapter: ChapterIdentifier): Promise<boolean> {
  // TODO: Implement cache lookup in Phase 3
  // For now, always returns false (new chapter)
  return false;
}

/**
 * Stub for chapter extraction (to be implemented in Phase 3)
 * Extracts dialog from chapter images using AI
 */
async function extractChapterDialogs(_chapter: ChapterIdentifier): Promise<string[]> {
  // TODO: Implement AI extraction in Phase 3
  // For now, returns placeholder
  throw new Error('Extraction not implemented - will be added in Phase 3');
}

/**
 * Get cost preview for a chapter before dubbing
 * Call this to show user the cost before they commit
 */
export async function getChapterCostPreview(
  userId: string,
  chapter: ChapterIdentifier,
): Promise<{
  cost: number;
  cached: boolean;
  balance: number;
  canAfford: boolean;
  message: string;
}> {
  const cached = await isChapterCached(chapter);
  const cost = getChapterCost(cached);
  const check = await checkBalanceForChapter(userId, cached);

  const costLabel = cached ? 'cached' : 'new';
  const message = check.hasEnough
    ? `This chapter: ${cost} credits (${costLabel})`
    : `Insufficient credits. Need ${cost}, have ${check.balance}.`;

  return {
    cost,
    cached,
    balance: check.balance,
    canAfford: check.hasEnough,
    message,
  };
}

/**
 * Dub a chapter with credit integration
 *
 * Flow:
 * 1. Check if chapter is cached
 * 2. Pre-check user balance
 * 3. If insufficient, throw InsufficientCreditsError
 * 4. Extract dialogs (expensive AI operation)
 * 5. Deduct credits only after successful extraction
 * 6. Return result with new balance
 */
export async function dubChapter(
  userId: string,
  chapter: ChapterIdentifier,
): Promise<DubResult> {
  // 1. Check cache status
  const cached = await isChapterCached(chapter);
  const cost = getChapterCost(cached);

  // 2. Pre-check balance before expensive operation
  const balanceCheck = await checkBalanceForChapter(userId, cached);

  if (!balanceCheck.hasEnough) {
    throw new InsufficientCreditsError(balanceCheck.balance, cost);
  }

  // 3. Perform extraction (expensive, not in transaction)
  // This is the AI call that takes time and costs money
  const dialogs = await extractChapterDialogs(chapter);

  // 4. Deduct credits AFTER successful extraction (post-deduct pattern)
  const metadata: ChapterMetadata = {
    mangaTitle: chapter.mangaTitle,
    chapterNumber: chapter.chapterNumber,
    platform: chapter.platform,
    sourceUrl: chapter.sourceUrl,
    cached,
  };

  const newBalance = await deductCredits(userId, cost, metadata);

  return {
    success: true,
    dialogs,
    creditsDeducted: cost,
    newBalance,
    cached,
  };
}

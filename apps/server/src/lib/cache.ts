import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { chapterCache, type PanelExtraction } from '../db/schema.js';

// Types for cache service
export interface ChapterCacheResult {
  cacheKey: string;
  extractions: PanelExtraction[];
  createdBy: string;
  createdAt: Date;
  modelVersion: string;
  accessCount: number;
}

export interface StoreCacheParams {
  cacheKey: string;
  extractions: PanelExtraction[];
  createdBy: string;
  modelVersion: string;
}

/**
 * Build normalized cache key from chapter metadata
 * Format: platform:series:chapter (all lowercase)
 */
export function buildCacheKey(platform: string, series: string, chapter: string): string {
  return `${platform.toLowerCase()}:${series.toLowerCase()}:${chapter.toLowerCase()}`;
}

/**
 * Check if a chapter is cached
 */
export async function isChapterCached(cacheKey: string): Promise<boolean> {
  const [result] = await db
    .select({ cacheKey: chapterCache.cacheKey })
    .from(chapterCache)
    .where(eq(chapterCache.cacheKey, cacheKey))
    .limit(1);

  return result !== undefined;
}

/**
 * Lookup cached chapter by key
 * Increments accessCount and updates lastAccessed on hit
 */
export async function getCachedChapter(cacheKey: string): Promise<ChapterCacheResult | null> {
  const [result] = await db
    .select()
    .from(chapterCache)
    .where(eq(chapterCache.cacheKey, cacheKey));

  if (!result) {
    return null;
  }

  // Update access tracking
  await db
    .update(chapterCache)
    .set({
      accessCount: sql`${chapterCache.accessCount} + 1`,
      lastAccessed: new Date(),
    })
    .where(eq(chapterCache.cacheKey, cacheKey));

  return {
    cacheKey: result.cacheKey,
    extractions: result.extractions as PanelExtraction[],
    createdBy: result.createdBy,
    createdAt: result.createdAt,
    modelVersion: result.modelVersion,
    accessCount: result.accessCount,
  };
}

/**
 * Store new chapter cache entry
 */
export async function storeChapterCache(params: StoreCacheParams): Promise<void> {
  await db.insert(chapterCache).values({
    cacheKey: params.cacheKey,
    extractions: params.extractions,
    createdBy: params.createdBy,
    modelVersion: params.modelVersion,
    createdAt: new Date(),
    accessCount: 0,
    lastAccessed: null,
  });
}

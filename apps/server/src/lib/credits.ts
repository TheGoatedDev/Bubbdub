import { eq, desc, sql, sum } from 'drizzle-orm';
import { PgSelect } from 'drizzle-orm/pg-core';
import { db } from '../db/index.js';
import { user, transactions } from '../db/schema.js';

// Types
export interface ChapterMetadata {
  mangaTitle: string;
  chapterNumber: string;
  platform: 'webtoon' | 'tapas' | 'mangadex';
  sourceUrl: string;
  cached: boolean;
}

export interface Transaction {
  id: string;
  amount: number;
  type: string;
  description: string;
  mangaTitle: string | null;
  chapterNumber: string | null;
  platform: string | null;
  sourceUrl: string | null;
  cached: boolean | null;
  createdAt: Date;
}

// Pagination helper
function withPagination<T extends PgSelect>(
  qb: T,
  page: number = 1,
  pageSize: number = 25,
) {
  return qb.limit(pageSize).offset((page - 1) * pageSize);
}

/**
 * Get user's current credit balance (cached value for fast reads)
 */
export async function getUserBalance(userId: string): Promise<number> {
  const [result] = await db
    .select({ balance: user.creditBalance })
    .from(user)
    .where(eq(user.id, userId));

  return result?.balance ?? 0;
}

/**
 * Award credits to user (for signup bonus, promotions, etc.)
 * Creates transaction record and updates cached balance atomically
 */
export async function awardCredits(
  userId: string,
  amount: number,
  type: string,
  description: string,
): Promise<number> {
  return await db.transaction(async (tx) => {
    // 1. Create transaction record
    await tx.insert(transactions).values({
      userId,
      amount, // Positive for credit addition
      type,
      description,
    });

    // 2. Update balance atomically
    const [result] = await tx
      .update(user)
      .set({ creditBalance: sql`${user.creditBalance} + ${amount}` })
      .where(eq(user.id, userId))
      .returning({ newBalance: user.creditBalance });

    if (!result) {
      throw new Error(`User not found: ${userId}`);
    }

    return result.newBalance;
  });
}

/**
 * Deduct credits for chapter dubbing
 * Uses atomic UPDATE with RETURNING to prevent race conditions
 * Rolls back if balance would go negative
 */
export async function deductCredits(
  userId: string,
  cost: number,
  metadata: ChapterMetadata,
): Promise<number> {
  const description = `Read ${metadata.mangaTitle} Ch.${metadata.chapterNumber}`;

  return await db.transaction(async (tx) => {
    // 1. Create transaction record (negative amount for deduction)
    await tx.insert(transactions).values({
      userId,
      amount: -cost,
      type: 'chapter_read',
      description,
      mangaTitle: metadata.mangaTitle,
      chapterNumber: metadata.chapterNumber,
      platform: metadata.platform,
      sourceUrl: metadata.sourceUrl,
      cached: metadata.cached,
    });

    // 2. Atomically update and check balance
    const [result] = await tx
      .update(user)
      .set({ creditBalance: sql`${user.creditBalance} - ${cost}` })
      .where(eq(user.id, userId))
      .returning({ newBalance: user.creditBalance });

    // 3. Rollback if insufficient funds
    if (!result || result.newBalance < 0) {
      tx.rollback();
      throw new Error(`Insufficient credits. Cost: ${cost}, Balance: ${(result?.newBalance ?? 0) + cost}`);
    }

    return result.newBalance;
  });
}

/**
 * Check if user has sufficient credits for an operation
 * Use this BEFORE starting expensive operations (extraction)
 */
export async function hasEnoughCredits(userId: string, cost: number): Promise<boolean> {
  const balance = await getUserBalance(userId);
  return balance >= cost;
}

/**
 * Get paginated transaction history for a user
 * Ordered by createdAt DESC (newest first)
 * Default page size: 25 (within 20-50 range per CONTEXT.md)
 */
export async function getTransactionHistory(
  userId: string,
  page: number = 1,
  pageSize: number = 25,
): Promise<Transaction[]> {
  const query = db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      type: transactions.type,
      description: transactions.description,
      mangaTitle: transactions.mangaTitle,
      chapterNumber: transactions.chapterNumber,
      platform: transactions.platform,
      sourceUrl: transactions.sourceUrl,
      cached: transactions.cached,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .where(eq(transactions.userId, userId))
    .orderBy(desc(transactions.createdAt));

  return await withPagination(query.$dynamic(), page, pageSize);
}

/**
 * Get total transaction count for pagination
 */
export async function getTransactionCount(userId: string): Promise<number> {
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .where(eq(transactions.userId, userId));

  return result?.count ?? 0;
}

/**
 * Verify cached balance matches computed balance from transactions
 * Use for debugging/auditing, not in hot path
 */
export async function verifyUserBalance(userId: string): Promise<{
  stored: number;
  computed: number;
  match: boolean;
}> {
  // Get stored balance
  const [userRecord] = await db
    .select({ balance: user.creditBalance })
    .from(user)
    .where(eq(user.id, userId));

  // Compute balance from transaction sum
  const [sumResult] = await db
    .select({ total: sum(transactions.amount) })
    .from(transactions)
    .where(eq(transactions.userId, userId));

  const computed = Number(sumResult?.total) || 0;
  const stored = userRecord?.balance ?? 0;

  return {
    stored,
    computed,
    match: stored === computed,
  };
}

// Credit cost constants (per CONTEXT.md)
export const CREDIT_COSTS = {
  NEW_CHAPTER: 4,     // First extraction of a chapter (no cache)
  CACHED_CHAPTER: 2,  // Re-reading already extracted chapter
} as const;

/**
 * Get the credit cost for dubbing a chapter
 * @param cached - Whether the chapter has been previously extracted
 * @returns Cost in credits (4 for new, 2 for cached)
 */
export function getChapterCost(cached: boolean): number {
  return cached ? CREDIT_COSTS.CACHED_CHAPTER : CREDIT_COSTS.NEW_CHAPTER;
}

/**
 * Check if user has enough credits to dub a chapter
 * Returns detailed result for pre-check before starting extraction
 */
export interface BalanceCheck {
  hasEnough: boolean;
  balance: number;
  cost: number;
  cached: boolean;
  shortfall?: number;  // How many credits short (only if hasEnough is false)
}

export async function checkBalanceForChapter(
  userId: string,
  cached: boolean,
): Promise<BalanceCheck> {
  const balance = await getUserBalance(userId);
  const cost = getChapterCost(cached);
  const hasEnough = balance >= cost;

  return {
    hasEnough,
    balance,
    cost,
    cached,
    shortfall: hasEnough ? undefined : cost - balance,
  };
}

/**
 * Error class for insufficient credits
 * Includes helpful information for UI error display
 */
export class InsufficientCreditsError extends Error {
  public readonly balance: number;
  public readonly cost: number;
  public readonly shortfall: number;

  constructor(balance: number, cost: number) {
    super(
      `Insufficient credits. You need ${cost} credits but only have ${balance}. ` +
      `Visit your account page to view your credit balance.`
    );
    this.name = 'InsufficientCreditsError';
    this.balance = balance;
    this.cost = cost;
    this.shortfall = cost - balance;
  }
}

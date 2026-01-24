import { Router, Request, Response } from 'express';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { requireAuth } from '../middleware/require-auth.js';
import { upload } from '../middleware/upload.js';
import {
  sessionCreateLimiter,
  uploadLimiter,
  statusLimiter,
} from '../middleware/rate-limit.js';
import { sessionStore, type SessionState, type PanelUploadData } from '../lib/session-store.js';
import {
  buildCacheKey,
  getCachedChapter,
  isChapterCached,
} from '../lib/cache.js';
import {
  createSessionSchema,
  uploadPanelBodySchema,
  sessionIdParamSchema,
} from '../lib/validation.js';
import {
  getChapterCost,
  CREDIT_COSTS,
  checkBalanceForChapter,
  deductCredits,
  type ChapterMetadata,
} from '../lib/credits.js';
import {
  processChapterExtraction,
  type PanelData,
} from '../lib/extraction.js';
import { validateImageBuffer, ImageValidationError } from '../lib/file-validation.js';

export const extractionRouter = Router();

/**
 * Trigger extraction asynchronously when all panels are uploaded
 * This runs in background - client polls /status for results
 */
async function triggerExtraction(session: SessionState, userId: string): Promise<void> {
  const sessionId = session.id;

  try {
    // Mark as processing
    sessionStore.updateStatus(sessionId, 'processing');

    // Get all panel data
    const panelDataArray = sessionStore.getPanelDataArray(sessionId);

    // Convert to extraction format
    const panels: PanelData[] = panelDataArray.map(p => ({
      panelIndex: p.panelIndex,
      imageBuffer: p.imageBuffer,
      mimeType: p.mimeType,
    }));

    // Process extraction (handles cache storage and credit deduction)
    const result = await processChapterExtraction(
      userId,
      {
        platform: session.platform,
        series: session.series,
        chapter: session.chapter,
        sourceUrl: '', // URL not needed for extraction, only for credit logging
      },
      panels
    );

    // Mark as completed
    sessionStore.updateStatus(sessionId, 'completed');

    // Clear panel data to free memory
    sessionStore.clearPanelData(sessionId);

    console.log(`Extraction completed for session ${sessionId}, cached: ${result.cached}, credits: ${result.creditsDeducted}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    sessionStore.updateStatus(sessionId, 'failed', message);
    console.error(`Extraction failed for session ${sessionId}:`, error);
  }
}

/**
 * POST /api/extraction/sessions
 * Start a new extraction session
 *
 * Body: { platform, series, chapter, panelCount }
 * Response: { sessionId, cached, cost } or { cached: true, results } if already cached
 */
extractionRouter.post('/sessions', sessionCreateLimiter, requireAuth, async (req: Request, res: Response) => {
  // Validate request body
  const parseResult = createSessionSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: 'Validation failed',
      details: parseResult.error.errors,
    });
  }

  const { platform, series, chapter, panelCount } = parseResult.data;
  const userId = req.user!.id;

  // Build cache key
  const cacheKey = buildCacheKey(platform, series, chapter);

  // Check if chapter is already cached
  const cached = await isChapterCached(cacheKey);

  if (cached) {
    // Return cached results immediately per CONTEXT.md
    const cachedData = await getCachedChapter(cacheKey);
    if (cachedData) {
      // Deduct cached chapter cost (2 credits)
      const cost = CREDIT_COSTS.CACHED_CHAPTER;
      const balanceCheck = await checkBalanceForChapter(userId, true);

      if (!balanceCheck.hasEnough) {
        return res.status(402).json({
          error: 'Insufficient credits',
          balance: balanceCheck.balance,
          cost,
          shortfall: balanceCheck.shortfall,
        });
      }

      // Deduct credits for cached access
      const metadata: ChapterMetadata = {
        mangaTitle: series,
        chapterNumber: chapter,
        platform,
        sourceUrl: '', // Not available at this point
        cached: true,
      };

      const newBalance = await deductCredits(userId, cost, metadata);

      return res.json({
        cached: true,
        cost,
        newBalance,
        results: cachedData.extractions.map(p => p.dialogs),
      });
    }
  }

  // Pre-check balance before creating session
  const balanceCheck = await checkBalanceForChapter(userId, cached);
  if (!balanceCheck.hasEnough) {
    return res.status(402).json({
      error: 'Insufficient credits',
      balance: balanceCheck.balance,
      cost: balanceCheck.cost,
      shortfall: balanceCheck.shortfall,
    });
  }

  // Create new session
  const session = sessionStore.create({
    userId,
    cacheKey,
    platform,
    series,
    chapter,
    panelCount,
  });

  res.status(201).json({
    sessionId: session.id,
    cached: false,
    cost: CREDIT_COSTS.NEW_CHAPTER,
  });
});

/**
 * POST /api/extraction/sessions/:sessionId/panels
 * Upload a single panel image
 *
 * Form data: { image: File, panelIndex: number }
 * Response: 202 Accepted
 */
extractionRouter.post(
  '/sessions/:sessionId/panels',
  uploadLimiter,
  requireAuth,
  upload.single('image'),
  async (req: Request, res: Response) => {
    const file = req.file;

    try {
      // Validate sessionId param
      const paramResult = sessionIdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        return res.status(400).json({
          error: 'Invalid session ID',
          details: paramResult.error.errors,
        });
      }

      // Validate body (panelIndex)
      const bodyResult = uploadPanelBodySchema.safeParse(req.body);
      if (!bodyResult.success) {
        return res.status(400).json({
          error: 'Invalid panel index',
          details: bodyResult.error.errors,
        });
      }

      const { sessionId } = paramResult.data;
      const { panelIndex } = bodyResult.data;

      // Get session
      const session = sessionStore.get(sessionId);
      if (!session) {
        return res.status(404).json({ error: 'Session not found or expired' });
      }

      // Verify user owns this session
      if (session.userId !== req.user!.id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      // Verify session is still accepting uploads
      if (session.status !== 'pending') {
        return res.status(409).json({
          error: 'Session is no longer accepting uploads',
          status: session.status,
        });
      }

      // Verify panelIndex is in range
      if (panelIndex < 1 || panelIndex > session.panelCount) {
        return res.status(400).json({
          error: `Panel index must be between 1 and ${session.panelCount}`,
        });
      }

      // Check file was uploaded
      if (!file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Read image into buffer before deleting file
      const imageBuffer = await fs.readFile(file.path);

      // Validate file (magic bytes + dimensions) per CONTEXT.md
      try {
        await validateImageBuffer(imageBuffer);
      } catch (error) {
        if (error instanceof ImageValidationError) {
          return res.status(error.statusCode).json({ error: error.message });
        }
        throw error;
      }

      const mimeType = file.mimetype;

      // Generate image hash for deduplication
      const imageHash = crypto
        .createHash('sha256')
        .update(imageBuffer)
        .digest('hex');

      // Store panel data in session (buffer + metadata)
      const panelData: PanelUploadData = {
        panelIndex,
        imageBuffer,
        mimeType,
        imageHash,
      };
      sessionStore.storePanelData(sessionId, panelData);

      // Check if all panels uploaded
      if (sessionStore.isComplete(sessionId)) {
        // Trigger extraction asynchronously
        // Don't await - let client poll for results
        triggerExtraction(session, req.user!.id).catch(err => {
          console.error('Extraction failed:', err);
          sessionStore.updateStatus(sessionId, 'failed', err.message);
        });
      }

      res.status(202).json({
        accepted: true,
        panelIndex,
        imageHash,
        complete: sessionStore.isComplete(sessionId),
        extractionTriggered: sessionStore.isComplete(sessionId),
      });
    } finally {
      // Always clean up uploaded file
      if (file) {
        await fs.unlink(file.path).catch(console.error);
      }
    }
  }
);

/**
 * GET /api/extraction/sessions/:sessionId/status
 * Poll for session status and results
 *
 * Response: { status, progress, results?, error? }
 */
extractionRouter.get('/sessions/:sessionId/status', statusLimiter, requireAuth, async (req: Request, res: Response) => {
  // Validate sessionId param
  const paramResult = sessionIdParamSchema.safeParse(req.params);
  if (!paramResult.success) {
    return res.status(400).json({
      error: 'Invalid session ID',
      details: paramResult.error.errors,
    });
  }

  const { sessionId } = paramResult.data;

  // Get session
  const session = sessionStore.get(sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found or expired' });
  }

  // Verify user owns this session
  if (session.userId !== req.user!.id) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const response: {
    sessionId: string;
    status: string;
    progress: { uploaded: number; total: number };
    results?: unknown;
    error?: string;
  } = {
    sessionId,
    status: session.status,
    progress: {
      uploaded: session.uploadedPanels.size,
      total: session.panelCount,
    },
  };

  // Include results if completed
  if (session.status === 'completed') {
    const cached = await getCachedChapter(session.cacheKey);
    if (cached) {
      response.results = cached.extractions.map(p => p.dialogs);
    }
  }

  // Include error if failed
  if (session.status === 'failed' && session.error) {
    response.error = session.error;
  }

  res.json(response);
});

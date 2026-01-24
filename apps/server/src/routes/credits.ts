import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import {
  getUserBalance,
  getTransactionHistory,
  getTransactionCount,
} from '../lib/credits.js';

export const creditsRouter = Router();

// All credit routes require authentication
creditsRouter.use(requireAuth);

/**
 * GET /api/credits/balance
 * Returns current credit balance for authenticated user
 *
 * Response: { balance: number }
 */
creditsRouter.get('/balance', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const balance = await getUserBalance(userId);

    res.json({ balance });
  } catch (error) {
    console.error('Error fetching balance:', error);
    res.status(500).json({ error: 'Failed to fetch balance' });
  }
});

/**
 * GET /api/credits/history
 * Returns paginated transaction history for authenticated user
 *
 * Query params:
 *   page: number (default: 1)
 *   pageSize: number (default: 25, max: 50)
 *
 * Response: {
 *   transactions: Transaction[],
 *   pagination: { page, pageSize, totalCount, totalPages }
 * }
 */
creditsRouter.get('/history', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Parse and validate pagination params
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const requestedPageSize = parseInt(req.query.pageSize as string) || 25;
    const pageSize = Math.min(50, Math.max(1, requestedPageSize)); // Clamp to 1-50

    // Fetch transactions and total count
    const [transactions, totalCount] = await Promise.all([
      getTransactionHistory(userId, page, pageSize),
      getTransactionCount(userId),
    ]);

    const totalPages = Math.ceil(totalCount / pageSize);

    res.json({
      transactions,
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching transaction history:', error);
    res.status(500).json({ error: 'Failed to fetch transaction history' });
  }
});

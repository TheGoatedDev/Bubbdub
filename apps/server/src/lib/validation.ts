// apps/server/src/lib/validation.ts

import { z } from 'zod';

/**
 * Strict string schema that rejects leading/trailing whitespace
 * Per CONTEXT.md: "Strict string handling: reject strings with leading/trailing whitespace"
 */
const strictString = (field: string) =>
  z.string().refine(
    (val) => val === val.trim(),
    { message: `${field} must not have leading or trailing whitespace` }
  );

// Platform enum per CONTEXT.md (webtoon, tapas, mangadex)
export const platformSchema = z.enum(['webtoon', 'tapas', 'mangadex']);

// Create session request body with strict validation
export const createSessionSchema = z.object({
  platform: platformSchema,
  series: z.string()
    .min(1, 'Series name is required')
    .max(200, 'Series name must be at most 200 characters')
    .refine(
      (val) => val === val.trim(),
      { message: 'Series name must not have leading or trailing whitespace' }
    )
    .transform(s => s.toLowerCase()),
  chapter: z.string()
    .min(1, 'Chapter identifier is required')
    .max(100, 'Chapter identifier must be at most 100 characters')
    .refine(
      (val) => val === val.trim(),
      { message: 'Chapter identifier must not have leading or trailing whitespace' }
    ),
  panelCount: z.number()
    .int('Panel count must be an integer')
    .positive('Panel count must be positive')
    .max(500, 'Panel count must be at most 500'),
});

// Panel upload params (sessionId from URL)
export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid('Invalid session ID format'),
});

// Panel upload body (panelIndex from form data)
export const uploadPanelBodySchema = z.object({
  panelIndex: z.coerce
    .number()
    .int('Panel index must be an integer')
    .min(1, 'Panel index must be at least 1')
    .max(500, 'Panel index must be at most 500'),
});

// Type exports for use in routes
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UploadPanelInput = z.infer<typeof uploadPanelBodySchema>;

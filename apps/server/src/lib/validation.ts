import { z } from 'zod';

// Platform enum per CONTEXT.md
export const platformSchema = z.enum(['webtoon', 'tapas', 'mangadex']);

// Create session request body
export const createSessionSchema = z.object({
  platform: platformSchema,
  series: z.string().min(1).max(200).transform(s => s.toLowerCase()),
  chapter: z.string().min(1).max(100),
  panelCount: z.number().int().positive().max(500),
});

// Panel upload params (sessionId from URL)
export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid(),
});

// Panel upload body (panelIndex from form data)
export const uploadPanelBodySchema = z.object({
  panelIndex: z.coerce.number().int().min(1).max(500),
});

// Type exports for use in routes
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UploadPanelInput = z.infer<typeof uploadPanelBodySchema>;

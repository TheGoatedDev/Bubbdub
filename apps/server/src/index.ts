import 'express-async-errors';
import express from "express";
import cors from "cors";
import fs from 'node:fs/promises';
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth/index.js";
import { requireAuth } from "./middleware/require-auth.js";
import { creditsRouter } from "./routes/credits.js";
import { extractionRouter } from './routes/extraction.js';
import { env } from "./env.js";

// Validate environment at startup (fail fast)
console.log(`Environment validated: ${env.nodeEnv} mode`);

const app = express();

// CORS middleware - allow frontend and extension origins
const allowedOrigins = [env.frontendUrl];
if (env.extensionId) {
  allowedOrigins.push(`chrome-extension://${env.extensionId}`);
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (extensions in some contexts)
      if (!origin) {
        return callback(null, true);
      }
      // Allow configured origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow any chrome-extension origin in development
      if (env.nodeEnv === 'development' && origin.startsWith('chrome-extension://')) {
        return callback(null, true);
      }
      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

// CRITICAL: Better Auth handler BEFORE express.json()
// Better Auth needs raw request body for some operations
app.all("/api/auth/*", toNodeHandler(auth));

// Now safe to add body parsing
app.use(express.json());

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Protected route example (for testing)
app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.user, session: req.session });
});

// Credits API routes (all require authentication)
app.use("/api/credits", creditsRouter);

// Extraction API routes (all require authentication)
app.use("/api/extraction", extractionRouter);

// Error handling middleware (must be last)
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);

  // Clean up uploaded file on error if present
  if (req.file) {
    fs.unlink(req.file.path).catch(console.error);
  }

  // Handle Multer file type errors - 415 Unsupported Media Type per CONTEXT.md
  if (err.message?.includes('Invalid file type')) {
    return res.status(415).json({
      error: 'Unsupported Media Type',
      message: err.message,
    });
  }

  // Handle Multer file size errors - 413 Payload Too Large per CONTEXT.md
  if (err.message?.includes('File too large') || err.name === 'MulterError' && (err as any).code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'Payload Too Large',
      message: 'File exceeds 5MB limit',
    });
  }

  // Handle JSON parse errors - specific details per CONTEXT.md
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({
      error: 'Invalid JSON',
      message: `Malformed JSON in request body: ${err.message}`,
    });
  }

  // Generic server error
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An unexpected error occurred',
  });
});

// Start server
app.listen(env.port, () => {
  console.log(`🚀 Server listening on port ${env.port}`);
  console.log(`📍 Health check: http://localhost:${env.port}/health`);
  console.log(`🌐 CORS enabled for: ${env.frontendUrl}`);
});

export { app };

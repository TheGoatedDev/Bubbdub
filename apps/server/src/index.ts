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

// CORS middleware - configured for frontend origin with credentials
app.use(
  cors({
    origin: env.frontendUrl,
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

  // Handle Multer errors
  if (err.message?.includes('Invalid file type')) {
    return res.status(400).json({ error: err.message });
  }

  res.status(500).json({
    error: err.message || 'Internal server error',
  });
});

// Start server
app.listen(env.port, () => {
  console.log(`🚀 Server listening on port ${env.port}`);
  console.log(`📍 Health check: http://localhost:${env.port}/health`);
  console.log(`🌐 CORS enabled for: ${env.frontendUrl}`);
});

export { app };

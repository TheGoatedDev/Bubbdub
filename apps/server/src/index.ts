import express from "express";
import cors from "cors";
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

// DO NOT add express.json() yet - Better Auth needs to be mounted first

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Start server
app.listen(env.port, () => {
  console.log(`🚀 Server listening on port ${env.port}`);
  console.log(`📍 Health check: http://localhost:${env.port}/health`);
  console.log(`🌐 CORS enabled for: ${env.frontendUrl}`);
});

export { app };

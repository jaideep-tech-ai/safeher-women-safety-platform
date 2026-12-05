import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { createDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createProfileRouter } from './routes/profile.js';
import { createAlertsRouter } from './routes/alerts.js';
import { createVolunteersRouter } from './routes/volunteers.js';
import { createResourcesRouter } from './routes/resources.js';
import { createAdminRouter } from './routes/admin.js';
import { createEventsRouter } from './routes/events.js';

export function createApp({ dbPath = config.dbPath, seed = true } = {}) {
  const db = createDatabase(dbPath);
  if (seed) {
    seedDatabase(db);
  }

  const app = express();
  const authMiddleware = createAuthMiddleware(db);

  app.use(
    helmet({
      contentSecurityPolicy: false // Allow Leaflet map tiles & inline styles in SPA
    })
  );
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'women-safety-platform', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', createAuthRouter(db, authMiddleware));
  app.use('/api', createProfileRouter(db, authMiddleware));
  app.use('/api/alerts', createAlertsRouter(db, authMiddleware));
  app.use('/api/volunteers', createVolunteersRouter(db, authMiddleware));
  app.use('/api/resources', createResourcesRouter(db, authMiddleware));
  app.use('/api/admin', createAdminRouter(db, authMiddleware));
  app.use('/api/events', createEventsRouter(authMiddleware));

  // Serve built React SPA in standalone Node production (Vercel CDN serves client/dist directly)
  if (!config.isVercel && fs.existsSync(config.clientDistDir)) {
    app.use(express.static(config.clientDistDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(config.clientDistDir, 'index.html'));
    });
  }

  // Central error handler
  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  return { app, db };
}

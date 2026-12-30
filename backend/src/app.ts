import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, isSupabaseConfigured, normalizeOrigin } from './config/env';
import { createSiteVisitRouter } from './routes/siteVisit.routes';
import {
  errorHandler,
  notFoundHandler,
} from './middleware/errorHandler';
import {
  supabaseStorageService,
  type StorageService,
} from './services/storage.service';
import {
  supabaseSiteVisitService,
  type SiteVisitService,
} from './services/siteVisit.service';

export interface AppDependencies {
  storageService?: StorageService;
  siteVisitService?: SiteVisitService;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  // Trust Railway / cloud reverse proxy headers (X-Forwarded-*)
  app.set('trust proxy', 1);
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (e.g., server-to-server, curl, healthchecks)
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = normalizeOrigin(origin);
        if (
          env.corsOrigins.includes('*') ||
          env.corsOrigins.includes(normalized)
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    })
  );

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      supabaseConfigured: isSupabaseConfigured(),
      bucket: env.storageBucket,
    });
  });

  app.use(
    '/api/site-visits',
    createSiteVisitRouter({
      storageService: deps.storageService ?? supabaseStorageService,
      siteVisitService: deps.siteVisitService ?? supabaseSiteVisitService,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

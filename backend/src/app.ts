import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, getDatabaseMode, normalizeOrigin } from './config/env';
import { createAuthRouter } from './routes/auth.routes';
import { createSiteVisitRouter } from './routes/siteVisit.routes';
import { createReportRouter } from './routes/report.routes';
import { createRequireAuth } from './middleware/requireAuth';
import {
  errorHandler,
  notFoundHandler,
} from './middleware/errorHandler';
import {
  databaseAuthService,
  type AuthService,
} from './services/auth.service';
import {
  supabaseStorageService,
  type StorageService,
} from './services/storage.service';
import {
  supabaseSiteVisitService,
  type SiteVisitService,
} from './services/siteVisit.service';

export type FrontendRequestHandler = (
  req: Request,
  res: Response
) => unknown | Promise<unknown>;

export interface AppDependencies {
  authService?: AuthService;
  storageService?: StorageService;
  siteVisitService?: SiteVisitService;
  frontendHandler?: FrontendRequestHandler;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  // Trust Railway / cloud reverse proxy headers (X-Forwarded-*)
  app.set('trust proxy', 1);

  // Scope security headers and JSON parsing strictly to /api so Next.js HTML
  // hydration scripts and blob: photo previews continue working uninterrupted.
  app.use('/api', helmet());

  // Same-origin deployments need no CORS headers; only enable if explicitly set.
  if (env.corsOrigins.length > 0) {
    app.use(
      '/api',
      cors({
        origin(origin, callback) {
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
        methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type'],
        credentials: true,
      })
    );
  }

  app.use('/api', express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    const databaseMode = getDatabaseMode();
    res.status(200).json({
      status: 'ok',
      supabaseConfigured: databaseMode !== 'unconfigured',
      databaseMode,
      bucket: env.storageBucket,
    });
  });

  const authService = deps.authService ?? databaseAuthService;
  const requireAuth = createRequireAuth(authService);
  const storageService = deps.storageService ?? supabaseStorageService;
  const siteVisitService = deps.siteVisitService ?? supabaseSiteVisitService;

  app.use('/api/auth', createAuthRouter(authService));

  app.use(
    '/api/site-visits',
    requireAuth,
    createSiteVisitRouter({
      storageService,
      siteVisitService,
    })
  );

  app.use(
    '/api/reports',
    requireAuth,
    createReportRouter({
      storageService,
      siteVisitService,
    })
  );

  // Handle unmatched /api routes and API errors with JSON responses.
  app.use('/api', notFoundHandler);
  app.use('/api', errorHandler);

  if (deps.frontendHandler) {
    const handler = deps.frontendHandler;
    app.all('*', (req, res) => {
      Promise.resolve(handler(req, res)).catch((err) => {
        if (env.nodeEnv !== 'test') {
          console.error('[Frontend]', err);
        }
        if (!res.headersSent) {
          res.status(500).send('Internal Server Error');
        }
      });
    });
  } else {
    app.use(notFoundHandler);
    app.use(errorHandler);
  }

  return app;
}

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createApp, type FrontendRequestHandler } from './app';
import {
  env,
  isDirectSupabaseDbUrl,
  isSupabaseConfigured,
} from './config/env';

interface NextServerInstance {
  prepare(): Promise<void>;
  getRequestHandler(): FrontendRequestHandler;
  close?: () => Promise<void>;
}

type NextFactory = (options: {
  dev: boolean;
  dir: string;
  hostname?: string;
  port?: number;
}) => NextServerInstance;

async function prepareFrontend(): Promise<NextServerInstance | null> {
  if (!env.serveFrontend) {
    return null;
  }

  const repoRoot = path.resolve(__dirname, '..', '..');
  const frontendDir = path.join(repoRoot, 'frontend');
  const frontendPkgPath = path.join(frontendDir, 'package.json');

  if (!fs.existsSync(frontendPkgPath)) {
    return null;
  }

  const isCompiled = path.basename(__dirname) === 'dist';
  const hasBuild = fs.existsSync(path.join(frontendDir, '.next', 'BUILD_ID'));
  const dev = !isCompiled && env.nodeEnv !== 'production';

  if (!dev && !hasBuild) {
    console.warn(
      '[Frontend] frontend/.next build not found. Starting API routes only. Run "npm run build" at repo root to serve both.'
    );
    return null;
  }

  const frontendRequire = createRequire(frontendPkgPath);
  const nextFactory = frontendRequire('next') as NextFactory;
  const nextApp = nextFactory({
    dev,
    dir: frontendDir,
    hostname: env.host,
    port: env.port,
  });

  await nextApp.prepare();
  return nextApp;
}

async function start(): Promise<void> {
  const nextApp = await prepareFrontend();
  const app = createApp({
    frontendHandler: nextApp?.getRequestHandler(),
  });

  const server = app.listen(env.port, env.host, () => {
    const mode = nextApp ? 'Unified (Next.js + Express API)' : 'API-only';
    console.log(
      `Site Visit Tracker [${mode}] listening on http://${env.host}:${env.port}`
    );
    if (!isSupabaseConfigured()) {
      console.warn(
        '[Config] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured. Database and storage endpoints will return 503 until configured.'
      );
    }
    if (isDirectSupabaseDbUrl(env.databaseUrl)) {
      console.warn(
        '[Config] DATABASE_URL uses a direct db.<ref>.supabase.co host (IPv6-only). This API connects via HTTPS using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY, which works on Railway.'
      );
    }
  });

  const shutdown = (signal: string): void => {
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      if (nextApp?.close) {
        await nextApp.close().catch(() => undefined);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('[Startup] Failed to start Site Visit Tracker:', err);
  process.exit(1);
});

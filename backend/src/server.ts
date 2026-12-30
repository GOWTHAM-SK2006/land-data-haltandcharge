import { createApp } from './app';
import {
  env,
  isDirectSupabaseDbUrl,
  isSupabaseConfigured,
} from './config/env';

const app = createApp();

const server = app.listen(env.port, env.host, () => {
  console.log(
    `Site Visit Tracker API listening on http://${env.host}:${env.port}`
  );
  if (!isSupabaseConfigured()) {
    console.warn(
      '[Config] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured. Database and storage endpoints will return 503 until configured.'
    );
  }
  if (isDirectSupabaseDbUrl(env.databaseUrl)) {
    console.warn(
      '[Config] DATABASE_URL uses a direct db.<ref>.supabase.co host (IPv6-only). This API connects via HTTPS using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY, which works on Railway. For direct psql/ORM tools on Railway, use Supabase Session Pooler (IPv4).'
    );
  }
});

function shutdown(signal: string): void {
  console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

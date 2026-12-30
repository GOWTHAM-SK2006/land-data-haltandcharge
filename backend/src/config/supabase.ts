import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from './env';
import { AppError } from '../middleware/errorHandler';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      503,
      'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return cachedClient;
}

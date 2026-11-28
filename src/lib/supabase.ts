import { createClient } from '@supabase/supabase-js';

// The publishable key is designed for browser use. Row-level security protects user data.
const SUPABASE_URL = 'https://wkibabbjsqtbvfjwoqec.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_boztGEiHFM1rKp7gGySpOA_ea9hge-R';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

import { createClient } from '@supabase/supabase-js';

export function getSupabaseStatus() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();

  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  return {
    connected: Boolean(url && key),
    url,
    key,
    keyPrefix: key ? key.slice(0, 8) + '...' : 'NONE',
  };
}

export function getSupabaseAdmin() {
  const { connected, url, key } = getSupabaseStatus();
  if (!connected) return null;

  // Custom fetch wrapper ensures new Supabase `sb_secret_...` / `sb_publishable_...` keys
  // never send a malformed `Authorization: Bearer sb_...` header even on older runtimes!
  const customFetch: typeof fetch = (input, init) => {
    if (key.startsWith('sb_') && init?.headers) {
      const headers = new Headers(init.headers as HeadersInit);
      const auth = headers.get('Authorization') || headers.get('authorization') || '';
      if (auth.includes('sb_')) {
        headers.delete('Authorization');
        headers.delete('authorization');
      }
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    }
    return fetch(input, init);
  };

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: customFetch },
  });
}

export function getTodayHKT(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

import { state } from './state.js';

export const SUPABASE_URL = 'https://ipqjdqvfyfgggykaazug.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_lYoZG-uKAFWKMzyu4YV45Q_64jU7CBW';

// Podgląd jako inna osoba (js/viewas.js) pokazuje jej przyciski, ale zapis poszedłby na konto admina. Dlatego
// w podglądzie żadna zmiana nie wychodzi z apki; błąd pokazuje miejsce, w którym ktoś kliknął.
const READS = /\/rest\/v1\/rpc\/(stake_to_accept|invite_accounts)|\/functions\/v1\/(book-lookup|fill-book-info)|\/auth\/v1\//;

export function guardedFetch(input, init = {}) {
  const url = typeof input === 'string' ? input : input.url || String(input);
  const method = (init.method || input.method || 'GET').toUpperCase();
  if (state.viewAs && !['GET', 'HEAD'].includes(method) && !READS.test(url)) {
    const body = JSON.stringify({ message: 'To tylko podgląd, nic się nie zapisuje.' });
    return Promise.resolve(new Response(body, { status: 403, headers: { 'Content-Type': 'application/json' } }));
  }
  return fetch(input, init);
}

// Klient sam dokłada token zalogowanego usera do każdego zapytania
export const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: guardedFetch } });

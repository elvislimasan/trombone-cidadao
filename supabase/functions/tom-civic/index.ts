import { createTomHttp } from '../_shared/tomHttp.js';
import { createTomInterpreter } from '../_shared/tomGemini.js';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const reserve = async () => {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const limit = Number(Deno.env.get('TOM_AI_DAILY_LIMIT') ?? 50);
  if (!key || !Number.isInteger(limit) || limit < 1 || limit > 200) return false;
  const response = await fetch(supabaseUrl + '/rest/v1/rpc/reserve_tom_ai_request', {
    method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_limit: limit }), signal: AbortSignal.timeout(2500),
  });
  return response.ok && await response.json() === true;
};

const handle = createTomHttp({
  supabaseUrl,
  interpret: createTomInterpreter({ apiKey: Deno.env.get('GEMINI_API_KEY'), model: Deno.env.get('TOM_GEMINI_MODEL') || Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash-lite', reserve }),
  anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  originAllowed: (origin: string) => origin === 'https://trombone-cidadao.vercel.app'
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
});

Deno.serve((request) => handle(request, request.headers.get('cf-connecting-ip') ?? 'edge'));

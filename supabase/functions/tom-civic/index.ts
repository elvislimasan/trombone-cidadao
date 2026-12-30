import { createTomHttp } from '../_shared/tomHttp.js';
import { createPilotAI } from '../_shared/tomPilotAI.js';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const serviceRpc = (name: string, body: object) => fetch(supabaseUrl + '/rest/v1/rpc/' + name, {
  method: 'POST', headers: { apikey: serviceKey!, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
  body: JSON.stringify(body), signal: AbortSignal.timeout(2500),
});
const reserve = async () => {
  const limit = Number(Deno.env.get('TOM_AI_DAILY_LIMIT') ?? 50);
  if (!serviceKey || !Number.isInteger(limit) || limit < 1 || limit > 200) return false;
  const response = await serviceRpc('reserve_tom_ai_request', { p_limit: limit });
  return response.ok && await response.json() === true;
};

const handle = createTomHttp({
  supabaseUrl,
  interpret: createPilotAI({
    supabaseUrl, apiKey: Deno.env.get('GEMINI_API_KEY'), reserve,
    onUsage: (usage: object) => console.info(JSON.stringify({ event: 'tom_ai_usage', ...usage })),
  }),
  anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  recordUnanswered: serviceKey ? async (sample: object) => {
    const response = await serviceRpc('record_tom_unanswered_question', sample);
    if (!response.ok) throw new Error('Falha ao registrar lacuna de cobertura');
  } : undefined,
  waitUntil: (task: Promise<void>) => EdgeRuntime.waitUntil(task),
});

Deno.serve((request) => handle(request, request.headers.get('cf-connecting-ip') ?? 'edge'));

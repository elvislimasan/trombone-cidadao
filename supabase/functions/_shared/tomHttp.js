import { createTomCivic, tomOriginAllowed, validateTomQuery, validateTomResultPage } from './tomCivic.js';
import { answerTomConversation } from './tomGemini.js';
import { createNeighborhoodLookup } from './tomNeighborhoods.js';
import { tomRephraseGuidance, unansweredSample } from './tomUnanswered.js';

const MAX_REQUEST_BYTES = 4096;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 18;
const MAX_KEYS = 512;
const VOTES = new Set(['helpful', 'error', 'source']);
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function requestBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(MAX_REQUEST_BYTES);
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > buffer.length) { await reader.cancel(); return null; }
    buffer.set(value, length);
    length += value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
}

export function createTomHttp({ supabaseUrl, anonKey, fetcher, interpret, recordUnanswered, waitUntil, log = console.info }) {
  const answer = createTomCivic({ supabaseUrl, anonKey, fetcher });
  const lookupNeighborhood = createNeighborhoodLookup({ supabaseUrl, anonKey, fetcher });
  const windowKeys = new Map();
  let previousWindow = 0;
  const receipts = new Map();

  return async function tomHttp(request, clientKey = 'local') {
    const origin = request.headers.get('origin');
    const headers = {
      'Cache-Control': 'no-store', Vary: 'Origin',
      'Access-Control-Allow-Headers': 'apikey, authorization, x-client-info, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
    const json = (value, status = 200) => Response.json(value, { status, headers });
    if (!anonKey || !tomOriginAllowed(supabaseUrl, null)) return json({ message: 'Tom indisponível neste ambiente.' }, 404);
    if (!tomOriginAllowed(supabaseUrl, origin)) return json({ message: 'Origem indisponível para este piloto.' }, 403);
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ message: 'Método indisponível.' }, 405);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({ message: 'Formato inválido.' }, 415);

    const timestamp = Date.now();
    const currentWindow = Math.floor(timestamp / WINDOW_MS);
    if (currentWindow !== previousWindow) { windowKeys.clear(); previousWindow = currentWindow; }
    const key = windowKeys.has(clientKey) || windowKeys.size < MAX_KEYS ? clientKey : '__overflow__';
    const uses = (windowKeys.get(key) ?? 0) + 1;
    if (uses > MAX_REQUESTS) return json({ message: 'Você atingiu o limite de consultas. Tente novamente em instantes.' }, 429);
    windowKeys.set(key, uses);

    let body;
    try { body = await requestBody(request); } catch { return json({ message: 'Requisição inválida.' }, 400); }
    if (body?.action === 'feedback') {
      const receipt = receipts.get(body.responseId);
      if (!UUID.test(body.responseId ?? '') || !VOTES.has(body.vote) || (receipt && receipt.expires < timestamp)) {
        return json({ message: 'Esta avaliação não está mais disponível.' }, 400);
      }
      if (receipt?.votes.has(body.vote)) return json({ saved: true });
      receipt?.votes.add(body.vote);
      log(JSON.stringify({ event: 'tom_feedback', responseId: body.responseId, vote: body.vote }));
      return json({ saved: true });
    }
    if (body?.action === 'results') {
      const query = validateTomResultPage(body);
      if (!query) return json({ message: 'O recorte dos resultados é inválido.' }, 400);
      try {
        return json(await answer(query));
      } catch {
        return json({ message: 'Não foi possível abrir os resultados. Tente novamente.' }, 503);
      }
    }
    const query = validateTomQuery(body);
    if (!query) return json({ message: 'Confira o município, a pergunta e as datas selecionadas.' }, 400);
    try {
      const { coverageGap, review, ...result } = await answerTomConversation(query, body.previousScope, answer, interpret, lookupNeighborhood);
      if (coverageGap) {
        result.guidance ||= tomRephraseGuidance(query.topic);
        const sample = recordUnanswered && !query.context && (review?.sample || unansweredSample(query.question));
        if (sample) {
          const capture = Promise.resolve()
            .then(() => recordUnanswered({ p_city_id: Number(result.city.id), p_topic: review?.topic || query.topic, p_reason: coverageGap, p_sample: sample }))
            .catch(() => log(JSON.stringify({ event: 'tom_unanswered_write_failed' })));
          if (waitUntil) waitUntil(capture);
          else await capture;
        }
      }
      while (receipts.size >= MAX_KEYS) receipts.delete(receipts.keys().next().value);
      receipts.set(result.id, { expires: timestamp + 60 * WINDOW_MS, votes: new Set() });
      log(JSON.stringify({ event: 'tom_query', responseId: result.id, kind: result.kind, cityId: result.city.id, results: result.items.length, durationMs: Date.now() - timestamp }));
      return json({ ...result, municipalScopeVersion: 1 });
    } catch {
      return json({ message: 'Não foi possível concluir a consulta. Tente novamente.' }, 503);
    }
  };
}

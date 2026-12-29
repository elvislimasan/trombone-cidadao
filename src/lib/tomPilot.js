import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/customSupabaseClient';
import { legislativeRpc } from '@/lib/legislative';
import { createTomCivic, planTomQuery, TOM_CITY, TOM_DEV_HOST, validateTomQuery, validateTomResultPage } from '../../supabase/functions/_shared/tomCivic.js';
import { describeSessionVotes } from '../../supabase/functions/_shared/tomLegislative.js';
import { answerTomConversation, lightingPeriodRequest } from '../../supabase/functions/_shared/tomGemini.js';
import { reportInsightContinuation } from '../../supabase/functions/_shared/tomReportInsights.js';
import { periodContinuation } from '../../supabase/functions/_shared/tomPeriods.js';
import { knowledgeFollowup } from '../../supabase/functions/_shared/tomKnowledge.js';
import { inventoryFollowup } from '../../supabase/functions/_shared/tomInventories.js';
import { treePlanFollowup, wantsTreePlan } from '../../supabase/functions/_shared/tomTreePlan.js';

export { TOM_CITY };
export const TOM_PATH = '/tom/assistente';
export const tomEnabled = !Capacitor.isNativePlatform()
  && import.meta.env.VITE_SUPABASE_URL?.startsWith(`https://${TOM_DEV_HOST}`)
  && (import.meta.env.DEV || ['localhost', '127.0.0.1', 'trombone-cidadao.vercel.app'].includes(window.location.hostname));

export const TOM_PROMPTS = [
  { topic: 'obras', question: 'Quais obras estão em andamento?' },
  { topic: 'broncas', question: 'Quais broncas foram resolvidas?' },
  { topic: 'guia', question: 'Como acompanhar uma bronca?' },
  { topic: 'todos', question: 'Quero registrar uma bronca' },
];

export const TOM_TOPIC_LABELS = {
  todos: 'Todos os temas', obras: 'Obras', broncas: 'Broncas', peticoes: 'Abaixo-assinados', guia: 'Guia de participação',
};

export async function requestTom(body, signal) {
  if (!body.action) {
    const validated = validateTomQuery(body);
    if (validated) body = { ...body, question: validated.question };
  }
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const url = `${supabaseUrl}/functions/v1/tom-civic`;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // For analyses on the older pilot function, use the same public-only query as the newer function.
  const direct = tomEnabled && new URL(supabaseUrl).hostname === TOM_DEV_HOST
    ? createTomCivic({ supabaseUrl, anonKey: key, fetcher: (input, options) => fetch(input, {
      ...options, signal: signal ? AbortSignal.any([signal, options.signal]) : options.signal,
    }) }) : null;
  if (direct && body.action === 'results' && body.resultSet?.pilotReportInsight === true && body.resultSet.topic === 'broncas') {
    const query = validateTomResultPage(body);
    if (query && query.resultSet.terms.length === 0) return direct(query);
  }
  const { data } = await supabase.auth.getSession();
  const headers = { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${data?.session?.access_token || key}` };
  let response;
  try {
    // Express a dated lighting continuation explicitly for versions of the function
    // that accept date filters but do not understand a period-only follow-up.
    const query = body.action ? body : lightingPeriodRequest(body) || body;
    response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(query), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Não foi possível conectar ao Tom. Verifique a conexão e tente novamente.');
  }
  const result = await response.json().catch(() => null);
  if (response.ok && result?.municipalScopeVersion === 1) return result;
  // O piloto também atende instalações da Edge Function anteriores ao recorte municipal.
  if (response.ok && direct && result && !body.action) {
    const query = validateTomQuery(body);
    if (query) {
      const plan = planTomQuery(query);
      if (plan.municipalPetitions || plan.tool === 'latestNews' || body.previousScope?.tool === 'latestNews' && periodContinuation(query.question)
          || plan.status === 'open' && plan.topics?.includes('broncas')) {
        const answer = await answerTomConversation(query, body.previousScope, direct);
        return { ...answer, id: result.id || answer.id };
      }
    }
  }
  const planning = !body.action && typeof body.question === 'string' && (treePlanFollowup(body, body.previousScope) ||
    wantsTreePlan(body.question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()));
  if (response.ok && (result?.treePlanAnswer || (!planning && (result?.reportInsight || result?.knowledgeVersion === 2)))) return result;

  if (direct && response.ok && result && !body.action) {
    const query = validateTomQuery(body);
    if (query && (['reportInsights', 'capabilities', 'knowledge', 'inventory', 'treePlan'].includes(planTomQuery(query).kind) || treePlanFollowup(query, body.previousScope) || inventoryFollowup(query, body.previousScope) || reportInsightContinuation(query, body.previousScope)
        || knowledgeFollowup(query, body.previousScope) || (['plantings', 'latestNews'].includes(body.previousScope?.tool) && periodContinuation(query.question)))) {
      const answer = await answerTomConversation(query, body.previousScope, direct);
      if (answer.reportInsight || answer.capabilities || answer.platformKnowledge || answer.kind === 'clarify') return {
        ...answer, id: result.id || answer.id,
        resultSets: answer.resultSets?.map(set => ({ ...set, pilotReportInsight: true })),
      };
    }
  }
  if (!response.ok || !result) throw new Error(result?.message || 'Não foi possível consultar o Tom. Tente novamente.');
  return result;
}

export async function requestTomSessionVotes(sessionId, selection, signal) {
  const session = await legislativeRpc(supabase, 'legislative_public', {
    p_city: Number(TOM_CITY.id), p_view: 'session', p_filters: { id: sessionId },
  }, signal);
  const answer = describeSessionVotes(session, selection);
  if (!answer) throw new Error('Resultados da sessão indisponíveis.');
  return answer;
}

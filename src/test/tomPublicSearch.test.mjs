import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { answerTomConversation } from '../../supabase/functions/_shared/tomGemini.js';
import { tomPeriod } from '../../supabase/functions/_shared/tomPeriods.js';

const streetId = '00000000-0000-4000-8000-000000000001';
const matter = { id: 123, type_data: { abbreviation: 'PLO' }, data: {
  number: 10, year: 2026, summary: 'Texto de abertura. '.repeat(18) + 'Reforço na iluminação pública.',
}, authors: [{ name: 'Autora de teste' }] };
const ready = { state: 'ready', types: [{ id: 2, data: { abbreviation: 'PLO' } }], total: 1, matters: [matter] };

function conversation(read) {
  const direct = createTomCivic({
    supabaseUrl: 'https://example.test', now: () => new Date('2026-12-30T12:00:00Z'),
    fetcher: async (input, options) => {
      const url = new URL(input);
      return read(url.pathname, url.searchParams, options.body && JSON.parse(options.body));
    },
  });
  return (question, scope, filters) => answerTomConversation(
    validateTomQuery({ question, cityId: '64', ...filters }), scope, direct, assert.fail);
}

test('pesquisa ementas, abre autoria e vínculos revisados e muda para notícias com o mesmo período', async () => {
  const queries = [];
  const ask = conversation((path, params, body) => {
    if (path === '/rest/v1/news') {
      queries.push(params);
      return Response.json([{ id: 17, title: 'Iluminação', date: '2026-09-15' }], { headers: { 'Content-Range': '0-0/1' } });
    }
    queries.push(body);
    if (body.p_view === 'matter') return Response.json({ state: 'ready', matter,
      related: [{ kind: 'street', title: 'Rua Um', href: '/mapa-pavimentacao/rua/' + streetId }] });
    return Response.json(ready);
  });
  const result = await ask('Quais matérias da Câmara sobre iluminação nos últimos seis meses?');
  assert.deepEqual(queries[0], { p_city: 64, p_view: 'matters', p_filters: { search: 'iluminação', start: '2026-07-01', end: '2026-12-30' } });
  assert.match(result.summary, /1 matéria legislativa.*Reforço na iluminação/);
  assert.equal(result.actions[1].to, '/camara/64/materias/123');
  const detail = await ask('Abra a primeira', result.scope);
  assert.match(detail.summary, /Autora de teste/);
  assert.equal(detail.actions[1].to, '/mapa-pavimentacao/rua/' + streetId);
  assert.match(detail.limitation, /vínculo editorial/);
  const news = await ask('E nas notícias?', detail.scope);
  assert.equal(news.actions[0].to, '/noticias/17');
  assert.equal(queries.at(-1).get('title'), 'ilike.*iluminação*');
  assert.equal(queries.at(-1).get('news_editorial_sources.city_id'), 'eq.64');
  assert.deepEqual(queries.at(-1).getAll('date'), ['gte.2026-07-01', 'lt.2026-12-31']);
  const earlier = await ask('E em 2025?', news.scope);
  assert.equal(earlier.period.from, '2025-01-01');
  assert.equal(earlier.period.basis, 'publicação');
  assert.deepEqual(tomPeriod('nos ultimos 2 meses', '2026-04-30'), { from: '2026-03-01', to: '2026-04-30' });
});

test('matéria por número usa tipo da fonte e recusa vínculo externo ou fonte indisponível', async () => {
  const calls = [];
  const ask = conversation((path, params, body) => {
    calls.push(body);
    if (body.p_view === 'matter') return Response.json({ state: 'ready', matter,
      related: [{ kind: 'report', href: 'https://example.test/' + streetId }] });
    return Response.json(ready);
  });
  const result = await ask('O que diz o PLO 10/2026?');
  assert.equal(calls[1].p_filters.type_id, 2);
  assert.equal(calls[1].p_filters.search, '10/2026');
  assert.equal(result.retryable, true);
  assert.equal(result.actions.length, 1);
  assert.equal(result.actions[0].to, '/camara/64/materias');
  const unavailable = conversation(() => Response.json({ state: 'pending' }));
  assert.equal((await unavailable('Quais matérias da Câmara sobre saúde?')).retryable, true);
  assert.equal((await unavailable('Quais matérias aprovadas sobre saúde?')).kind, 'clarify');
  assert.equal((await unavailable('Quais matérias da Câmara de Recife sobre saúde?')).kind, 'clarify');
  assert.equal((await unavailable('Notícias sobre saúde em 2025 e em 2026')).kind, 'clarify');
});

test('atividade da rua consulta o mapa da cidade, usa os totais e explicita proximidade', async () => {
  const calls = [];
  const ask = conversation((path, params, body) => {
    calls.push({ path, params, body });
    if (path === '/rest/v1/pavement_streets') {
      if (params.get('name') === 'ilike.Rua Teofanes') return Response.json([]);
      return Response.json([{ id: streetId, name: 'Rua Teófanes', status: 'paved' }], { headers: { 'Content-Range': '0-0/1' } });
    }
    return Response.json({ approximate: true, counts: { report_new: 35, work_update: 2, city_alert: 1 }, total: 38,
      items: [{ href: '/bronca/' + streetId, title: 'Registro público' }, { href: '//example.test' }] });
  });
  const answer = await ask('O que mudou na Rua Teofanes nos últimos 30 dias?');
  assert.equal(calls[0].params.get('city_id'), 'eq.64');
  assert.equal(calls[2].path, '/rest/v1/rpc/street_activity');
  assert.deepEqual(calls[2].body, { p_street: streetId, p_since: '2026-12-01T00:00:00-03:00' });
  assert.match(answer.summary, /pavimentada.*38 atividades/);
  assert.match(answer.limitation, /aproximada/);
  assert.equal(answer.actions.length, 2);
  assert.equal(answer.ranking[0].value, 35);
  assert.equal((await ask('E em 2025?', answer.scope)).kind, 'clarify');
  assert.equal(calls.length, 3);
});

test('ruas homônimas exigem escolha e dados parciais não geram totais', async () => {
  const row = { id: streetId, name: 'Rua Projetada 01 (Centro)' };
  const ask = conversation(() => Response.json([row, { ...row, id: streetId.slice(0, -1) + '2' }]));
  const response = await ask('O que aconteceu na Rua Projetada 01 (Centro)?');
  assert.equal(response.kind, 'clarify');
  assert.equal(response.actions.length, 3);
  const incomplete = conversation((path, params, body) => Response.json(body ? { counts: {}, items: [], approximate: false, total: 2 } : [row]));
  assert.equal((await incomplete('O que mudou na Rua Projetada 01 (Centro)?')).retryable, true);
});

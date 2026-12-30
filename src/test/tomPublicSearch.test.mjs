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

test('buracos usa a categoria real, mantém o filtro e distingue pavimentação de bronca', async () => {
  const calls = [];
  const ask = conversation((path, params) => {
    calls.push(params);
    return Response.json([], { headers: { 'Content-Range': '0-0/2' } });
  });
  const choice = await ask('Quantas broncas de pavimentação existem?');
  assert.equal(choice.kind, 'clarify');
  assert.equal(calls.length, 0);
  for (const q of ['Buracos', 'Quantos buracos tem na cidade?', 'Qual a quantidade de buracos em Floresta?']) {
    const result = await ask(q, choice.scope);
    assert.equal(result.reportTotal, 2, q);
    assert.match(result.limitation, /mesmo buraco/);
    assert.equal(calls.at(-1).get('category_id'), 'eq.buracos');
    assert.equal(calls.at(-1).get('status'), 'neq.duplicate');
    assert.equal(calls.at(-1).has('and'), false);
  }
  const total = await ask('Quantos buracos há em Floresta?');
  const open = await ask('E os abertos?', total.scope);
  assert.equal(calls.at(-1).get('status'), 'in.(pending,in-progress,pending_resolution)');
  assert.equal(open.scope.category, 'buracos');
  assert.equal((await ask('E em ruas pavimentadas?', open.scope)).kind, 'clarify');
  assert.equal((await ask('Tem um buraco no asfalto')).category, 'Buracos');
  assert.equal((await ask('Quantas ruas sem pavimentação?', choice.scope)).streetStatus, 'unpaved');
});

test('distingue categoria ausente de uma categoria cadastrada sem registros', async () => {
  const ask = conversation(path => path.endsWith('/categories') ? Response.json([])
    : Response.json([], { headers: { 'Content-Range': '*/0' } }));
  const result = await ask('Quantas broncas de segurança?');
  assert.equal(result.kind, 'clarify');
  assert.equal(result.reportTotal, undefined);
  assert.match(result.summary, /Não encontrei a categoria/);
});

test('cruza proximidade com registros públicos da cidade e não infere vínculo ou zero em caso de falha', async () => {
  const calls = [];
  let fail = false;
  const ask = conversation((path, params, body) => {
    if (path.endsWith('/pavement_streets')) return Response.json([{ id: streetId, name: 'Rua Um', status: 'paved' }]);
    if (path.endsWith('/get_street_focus')) {
      assert.equal(body.p_street_id, streetId);
      return Response.json({ street_id: streetId, city_id: 64, preciso: false, lat: -8, lng: -38,
        report_ids: [streetId, streetId], work_ids: [streetId] });
    }
    calls.push(params);
    assert.equal(params.get('city_id'), 'eq.64');
    assert.equal(params.get('id'), 'in.(' + streetId + ')');
    if (path.endsWith('/reports')) {
      assert.equal(params.get('is_public'), 'eq.true');
      assert.equal(params.get('moderation_status'), 'eq.approved');
      assert.equal(params.get('category_id'), 'eq.buracos');
      assert.equal(params.get('status'), 'neq.duplicate');
    } else {
      assert.equal(params.get('is_complete'), 'eq.true');
      if (fail) return new Response('', { status: 503 });
    }
    return Response.json([{ id: streetId }], { headers: { 'Content-Range': '0-0/1' } });
  });
  const result = await ask('Quantos buracos perto da Rua Um?');
  assert.match(result.summary, /pavimentada.*1 bronca pública.*1 obra pública/);
  assert.match(result.limitation, /150 m.*não confirma/);
  assert.equal((await ask('E em 2025?', result.scope)).kind, 'clarify');
  assert.equal(calls.length, 2);
  fail = true;
  assert.equal((await ask('Quantos buracos na Rua Um?')).retryable, true);
});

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

test('seleciona a segunda matéria, mantém a autoria e detecta reordenação', async () => {
  const second = { ...matter, id: 456, authors: [{ name: 'Segunda autora' }] };
  const rows = [matter, second];
  const calls = [];
  const ask = conversation((path, params, body) => {
    if (body.p_view !== 'matter') return Response.json({ ...ready, total: 2, matters: rows });
    calls.push(body.p_filters.id);
    return Response.json({ state: 'ready', matter: second, related: [] });
  });
  const list = await ask('Quais matérias da Câmara sobre iluminação?');
  const detail = await ask('Abra a segunda', list.scope);
  assert.equal(detail.actions[0].to, '/camara/64/materias/456');
  assert.match((await ask('Quem é o autor?', detail.scope)).summary, /Segunda autora/);
  rows.reverse();
  assert.match((await ask('Quem é o autor?', detail.scope)).summary, /mudou/);
  assert.equal((await ask('Abra a quarta', list.scope)).kind, 'clarify');
  assert.deepEqual(calls, [456,456]);
});

test('notícias mantêm período na seleção e recusam posições ausentes ou alteradas', async () => {
  const rows = [1, 2].map(id => ({ id, title: 'Saúde ' + id, date: '2025-01-02' }));
  const ask = conversation((path, params) => {
    assert.equal(params.get('date') === 'not.is.null' ? params.getAll('date')[1] : params.get('date'), 'gte.2025-01-01');
    return Response.json(rows, { headers: { 'Content-Range': '0-1/2' } });
  });
  for (const question of ['Quais as últimas notícias em 2025?', 'Quais notícias sobre saúde em 2025?']) {
    const list = await ask(question);
    assert.equal((await ask('Mostre a segunda', list.scope)).actions[0].to, '/noticias/' + rows[1].id);
    assert.equal((await ask('E a mais recente?', list.scope)).actions[0].to, '/noticias/' + rows[0].id);
    assert.equal((await ask('E a terceira?', list.scope)).kind, 'clarify');
    rows.reverse();
    assert.match((await ask('Mostre a segunda', list.scope)).summary, /mudou/);
  }
});

test('petições preservam situação, busca e período após orientação de assinatura', async () => {
  const calls = [];
  const ask = conversation((path, params) => {
    calls.push(params);
    return Response.json([], { headers: { 'Content-Range': '*/0' } });
  });
  const first = await ask('Quantas petições abertas sobre saúde em 2025?');
  const closed = await ask('E as encerradas?', first.scope);
  assert.equal(closed.scope.status, 'encerradas');
  const sign = await ask('Como faço para assinar?', closed.scope);
  assert.match(sign.summary, /encerradas.*visitante/);
  await ask('Qual delas tem mais assinaturas?', sign.scope);
  assert.equal(calls.length, 3);
  for (const params of calls.slice(1)) {
    assert.equal(params.get('status'), 'eq.closed');
    assert.match(params.get('and'), /saúde/);
    assert.match(params.get('created_at'), /2025-01-01/);
  }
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

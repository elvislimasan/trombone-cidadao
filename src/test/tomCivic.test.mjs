import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, planTomQuery, validateTomQuery, validateTomResultPage } from '../../supabase/functions/_shared/tomCivic.js';
import { describeSessionVotes } from '../../supabase/functions/_shared/tomLegislative.js';
import { createTomHttp } from '../../supabase/functions/_shared/tomHttp.js';

const query = (question, patch = {}) => validateTomQuery({ cityId: '64', question, ...patch });

test('conta broncas reincidentes além do limite do mapa e mantém o recorte de Floresta', async () => {
  const requests = [];
  const ask = createTomCivic({
    supabaseUrl: 'https://example.test', anonKey: 'public', now: () => new Date('2026-12-29T12:00:00Z'),
    fetcher: async (url, request) => {
      assert.equal(new URL(url).pathname, '/rest/v1/rpc/report_recurrence_count');
      requests.push(JSON.parse(request.body));
      return Response.json(145);
    },
  });
  const answer = await ask(query('Quantas broncas têm reincidências?'));
  assert.match(answer.summary, /145 broncas públicas reincidentes em Floresta nos últimos 12 meses/);
  assert.equal(answer.actions[0].to, '/mapa?reincidencias=1');
  assert.deepEqual(requests[0], { p_city: 64, p_category: null, p_from: null, p_to: null });
  await ask(query('Quantas reincidências de iluminação no mês passado?', { topic: 'broncas' }));
  assert.deepEqual(requests[1], { p_city: 64, p_category: 'iluminacao', p_from: '2026-11-01', p_to: '2026-11-30' });
  assert.equal((await ask(query('Quantas broncas reincidentes em Recife?'))).kind, 'clarify');
  assert.equal(requests.length, 2);
});

test('o Tom informa quando a fonte de reincidências falha', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async () => new Response(null, { status: 503 }) });
  const answer = await ask(query('Quantas reincidências tem em Floresta?'));
  assert.equal(answer.retryable, true);
  assert.equal(answer.counts, undefined);
});

test('postes apagados: distingue postes, broncas repetidas e broncas sem poste', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.invalid', anonKey: 'public', fetcher: async (url) => {
    const params = new URL(url).searchParams;
    for (const [field, value] of Object.entries({ city_id: 'eq.64', is_public: 'eq.true', moderation_status: 'eq.approved', category_id: 'eq.iluminacao', issue_type: 'eq.lamp_off', status: 'in.(pending,in-progress)' })) assert.equal(params.get(field), value);
    const rows = [8, 8, null].map((pole_id, n) => ({ pole_id, id: '00000000-0000-0000-0000-00000000000' + n }));
    return Response.json(rows, { headers: { 'Content-Range': '0-2/3' } });
  } });
  for (const question of ['Quantos postes apagados tinha na cidade?', 'Qual o número de lâmpadas apagadas em Floresta?']) {
    const result = await ask(query(question, { topic: 'obras' }));
    assert.deepEqual(result.lighting, { identifiedPoles: 1, openReports: 3, unlinkedReports: 1 });
    assert.equal(result.items.length, 3);
  }
  assert.equal((await ask(query('Quantos postes apagados em Recife?'))).kind, 'clarify');
});

test('Tom exige município piloto, datas válidas e contexto conhecido', () => {
  for (const patch of [{ cityId: '65' }, { from: '2026-02-31' }, { from: '2026-03-02', to: '2026-02-01' }, { context: { topic: 'obras', id: 'fora' } }]) {
    assert.equal(query('Quais obras?', patch), null);
  }
});

test('a consulta usa apenas a chave pública, com contagem exata, município e período', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.invalid', anonKey: 'public', fetcher: async (url, options) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('city_id'), 'eq.64');
    assert.equal(params.get('is_complete'), 'eq.true');
    assert.equal(params.get('status'), 'eq.in-progress');
    assert.equal(params.get('created_at'), 'gte.2026-01-01T00:00:00-03:00');
    assert.equal(options.headers.Authorization, 'Bearer public');
    return Response.json([{ id: 'fde177b3-332d-42ed-8d83-0e8c830fa247', title: 'Exemplo', description: 'texto não autorizado para a resposta' }], { headers: { 'Content-Range': '0-0/3' } });
  } });
  const result = await ask(query('Quais obras estão em andamento em 2026?'));
  assert.equal(result.items.length, 1);
  assert.equal(result.counts[0].total, 3);
  assert.equal(result.items[0].description, undefined);
});

test('fonte indisponível é distinguida de busca vazia, guia e pergunta ambígua', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.invalid', anonKey: 'public', fetcher: async () => Response.error() });
  assert.match((await ask(query('Quais obras?'))).summary, /indisponíveis/);
  assert.equal((await ask(query('Como acompanhar uma bronca?'))).kind, 'guide');
  assert.equal((await ask(query('Qual?'))).kind, 'clarify');
});

test('a paginação consulta a mesma fonte, situação, bairro e data da resposta', async () => {
  const requests = [];
  const ask = createTomCivic({
    supabaseUrl: 'https://example.invalid', anonKey: 'public', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async url => {
      requests.push(new URL(url).searchParams);
      return Response.json([{ id: 'fde177b3-332d-42ed-8d83-0e8c830fa247', title: 'Bronca pública' }], { headers: { 'Content-Range': '0-0/29' } });
    },
  });
  const answer = await ask(query('Quantas broncas resolvidas no Centro no mês passado?'));
  const [resultSet] = answer.resultSets;
  assert.equal(resultSet.total, 29);
  const page = await ask(validateTomResultPage({ resultSet, page: 2 }));
  assert.equal(page.page, 2);
  assert.equal(page.total, 29);
  assert.equal(requests[1].get('offset'), '20');
  assert.equal(requests[1].get('limit'), '20');
  for (const field of ['neighborhood', 'resolved_at', 'status', 'city_id', 'is_public', 'moderation_status', 'order']) {
    assert.deepEqual(requests[1].getAll(field), requests[0].getAll(field));
  }
  assert.equal(requests[1].has('and'), false);
  assert.equal(validateTomResultPage({ resultSet, page: 0 }), null);
  assert.equal(validateTomResultPage({ resultSet: { ...resultSet, order: 'value' }, page: 1 }), null);
});

test('compara broncas de iluminação por bairro cadastrado, preservando aliases e identificando empates', async () => {
  const neighborhoods = [{ name: 'Centro' }, { name: 'São Francisco de Assis (DNER)' }];
  const rows = ['DNER', 'São Francisco de Assis (DNER)', 'Centro', 'centro', null].map((neighborhood, index) => ({
    id: '00000000-0000-0000-0000-00000000000' + index, neighborhood,
  }));
  const ask = createTomCivic({
    supabaseUrl: 'https://example.invalid', anonKey: 'public', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async url => {
      const request = new URL(url);
      if (request.pathname.endsWith('/bairros')) return Response.json(neighborhoods);
      assert.equal(request.searchParams.get('category_id'), 'eq.iluminacao');
      assert.equal(request.searchParams.get('city_id'), 'eq.64');
      assert.equal(request.searchParams.get('moderation_status'), 'eq.approved');
      assert.equal(request.searchParams.get('is_public'), 'eq.true');
      assert.equal(request.searchParams.has('issue_type'), false);
      assert.equal(request.searchParams.get('created_at'), 'gte.2026-11-01T00:00:00-03:00');
      return Response.json(rows, { headers: { 'Content-Range': '0-4/5' } });
    },
  });
  const answer = await ask(query('Qual bairro tem mais broncas de iluminação no mês passado?'));
  assert.match(answer.summary, /empate entre 2 bairros/);
  assert.match(answer.limitation, /1 sem bairro identificado/);
  assert.deepEqual(answer.ranking, [{ label: 'Centro', value: '2' }, { label: 'São Francisco de Assis (DNER)', value: '2' }]);
  assert.equal(answer.resultSets[0].total, 5);
});

test('classifica todos os bairros na pergunta do chat e conta também registros fora do ranking', async () => {
  const ids = Array.from({ length: 5 }, (_, index) => '00000000-0000-0000-0000-00000000000' + index);
  const rows = ['Centro', 'centro', 'Centro', 'DNER', null].map((neighborhood, index) => ({ id: ids[index], neighborhood }));
  const requests = [];
  const ask = createTomCivic({
    supabaseUrl: 'https://example.invalid', anonKey: 'public',
    fetcher: async (url, options) => {
      const request = new URL(url), params = request.searchParams;
      if (request.pathname.endsWith('/bairros')) return Response.json([{ name: 'Centro' }, { name: 'São Francisco de Assis (DNER)' }]);
      requests.push(params);
      assert.equal(options.headers.Authorization, 'Bearer public');
      assert.equal(params.get('city_id'), 'eq.64');
      assert.equal(params.get('moderation_status'), 'eq.approved');
      assert.equal(params.get('is_public'), 'eq.true');
      assert.equal(params.get('status'), 'neq.duplicate');
      assert.equal(params.has('and'), false);
      assert.equal(params.has('category_id'), false);
      return params.has('id') ? Response.json(rows.slice(2))
        : Response.json(rows.slice(0, 2), { headers: { 'Content-Range': '0-1/5' } });
    },
  });
  const answer = await ask(query('Quais os bairros com maior numero de broncas?'));
  assert.match(answer.summary, /Centro lidera com 3 broncas públicas/);
  assert.match(answer.limitation, /1 sem bairro identificado/);
  assert.deepEqual(answer.ranking, [{ label: 'Centro', value: '3' }, { label: 'São Francisco de Assis (DNER)', value: '1' }]);
  assert.equal(answer.resultSets[0].total, 5);
  assert.equal(requests[1].get('id'), 'gt.' + ids[1]);
  assert.equal(answer.scope.dimension, 'neighborhood');
});

test('resumo por situação e taxa de resolução usam o cadastro do período', async () => {
  const rows = ['resolved', 'pending', 'pending_resolution', 'resolved'].map((status, index) => ({
    id: '00000000-0000-0000-0000-00000000000' + index, status,
  }));
  const ask = createTomCivic({
    supabaseUrl: 'https://example.invalid', anonKey: 'public', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async url => {
      const params = new URL(url).searchParams;
      assert.equal(params.get('status'), 'neq.duplicate');
      assert.equal(params.has('resolved_at'), false);
      assert.equal(params.get('created_at'), 'gte.2026-11-01T00:00:00-03:00');
      return Response.json(rows, { headers: { 'Content-Range': '0-3/4' } });
    },
  });
  const status = await ask(query('Quantas broncas abertas e resolvidas no mês passado?'));
  assert.deepEqual(status.ranking.map(row => row.value), ['1', '0', '1', '2']);
  const rate = await ask(query('Qual o percentual de broncas resolvidas no mês passado?'));
  assert.match(rate.summary, /50% de resolução.*2 de 4/);
});

test('explica a cobertura e pede recorte válido sem consultar fontes fora de Floresta', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.invalid', anonKey: 'public', fetcher: assert.fail });
  const guide = await ask(query('O que o Tom pode consultar?'));
  assert.equal(guide.capabilities, true);
  assert.ok(guide.suggestions.some(text => text.includes('Câmara')));
  const otherCity = await ask(query('Quais bairros têm mais broncas em Recife?'));
  assert.equal(otherCity.kind, 'clarify');
  assert.equal(otherCity.ranking, undefined);
  assert.equal(planTomQuery(query('Onde a população mais reclama?')).insight.dimension, 'neighborhood');
  assert.equal(planTomQuery(query('Quais são os problemas mais relatados em Floresta?')).insight.dimension, 'category');
  const category = planTomQuery(query('Quantas broncas da categoria limpeza?')).insight;
  assert.equal(category.category, 'limpeza');
  assert.equal(category.area, '');
});

test('encaminha consultas de valor pago às fontes da Prefeitura', async () => {
  const ask = createTomCivic({ supabaseUrl: 'https://example.invalid', anonKey: 'public', fetcher: assert.fail });
  const answer = await ask(query('Quanto a prefeitura pagou pela reforma da UBS?'));
  assert.equal(answer.kind, 'unsupported');
  assert.match(answer.summary, /Portal da Transparência de Floresta/);
  assert.match(answer.guidance, /valor cadastrado/);
  assert.equal(answer.actions[0].to, 'https://floresta.pe.gov.br/dados-abertos/');
});

test('explica cada projeto com o nome do tipo por extenso e só inclui votações com resultado', async () => {
  const matter = (id, number, summary) => ({
    id, data: { number, year: 2026, summary }, type_data: { abbreviation: 'PLO', name: 'Projeto de Lei Ordinária' },
  });
  const session = { id: 674, data: { date: '2026-12-23', label: '63ª sessão ordinária' } };
  const agenda = [
    { id: 1, data: { result: 'Aprovado' }, matter: matter(7757, 92, 'Abre no orçamento vigente crédito adicional suplementar e dá outras providências.') },
    { id: 2, data: { result: 'Rejeitado' }, matter: matter(7758, 93, 'Cria um programa municipal de leitura.') },
    { id: 3, data: { result: null }, matter: matter(7759, 94, 'Muda o horário das audiências.') },
    { id: 4, data: { result: 'Retirado de pauta' }, matter: matter(7760, 95, '') },
  ];
  const ask = createTomCivic({
    supabaseUrl: 'https://example.invalid', anonKey: 'public', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async (_, { body }) => {
      const request = JSON.parse(body);
      assert.equal(request.p_city, 64);
      return request.p_view === 'sessions' ? Response.json({ state: 'ready', sessions: [session] })
        : Response.json({ state: 'ready', session, agenda });
    },
  });
  const answer = await ask(query('O que foi votado na última sessão da Câmara?'));
  assert.match(answer.summary, /Projeto de Lei Ordinária nº 92\/2026/);
  assert.match(answer.summary, /reforçar verbas já previstas/);
  assert.match(answer.summary, /a ementa consultada não informa o valor nem a destinação/i);
  assert.doesNotMatch(answer.summary, /\bPLO\b|Muda o horário/);
  assert.equal(answer.sessionVotes.items[0].href, '/camara/64/materias/7757');
  assert.equal(answer.sessionVotes.items[2].description, 'A descrição desta matéria está indisponível no acervo consultado.');
  const rejected = await ask(query('Quais projetos foram rejeitados na última sessão?'));
  assert.deepEqual(rejected.sessionVotes.items.map(item => item.outcome), ['Rejeitado']);
  const approved = await ask(query('O que a Câmara aprovou na última sessão?'));
  assert.deepEqual(approved.sessionVotes.items.map(item => item.outcome), ['Aprovado']);
});

test('detalhes conferidos do projeto são vinculados à versão do registro público', () => {
  const matter = {
    id: 7757, hash: '604621236a9001f40ed727b0c7563f665b2cfb618d491e6f1d5071998c42200e',
    data: { number: 92, year: 2026, summary: 'Abre no orçamento vigente crédito adicional suplementar.' },
    type_data: { abbreviation: 'PLO' },
  };
  const session = { session: { data: { date: '2026-12-23' } }, agenda: [{ id: 1, matter, data: { result: 'Aprovado' } }] };
  const compact = describeSessionVotes(session, 'all').sessionVotes;
  const [verified] = compact.items;
  assert.match(verified.description, /R\$ 3,5 milhões/);
  assert.match(verified.documentHref, /projeto_de_lei_n_92-2026\.pdf/);
  assert.equal(compact.date, '23/12/2026');
  assert.equal(compact.approvedProjects, 1);
  assert.equal(compact.featuredId, verified.id);
  assert.equal(verified.budget.amount, 3500000);
  assert.equal(verified.budget.transport.reduction, 1000000);
  matter.hash = 'versão posterior';
  const current = describeSessionVotes(session, 'all').sessionVotes.items[0];
  assert.match(current.description, /A ementa consultada não informa o valor/);
  assert.equal(current.documentHref, undefined);
  assert.equal(current.budget, undefined);
});

test('o Tom atende Floresta nos domínios do ambiente correspondente', async () => {
  const dev = 'https://trombone-cidadao.vercel.app';
  const prod = 'https://trombonecidadao.com.br';
  for (const [supabaseUrl, origin, other] of [
    ['https://xxdletrjyjajtrmhwzev.supabase.co', dev, prod],
    ['https://mrejgpcxaevooofyenzq.supabase.co', prod, dev],
  ]) {
    const handle = createTomHttp({ supabaseUrl, anonKey: 'test', fetcher: assert.fail, log() {} });
    const request = (origin, cityId) => handle(new Request(supabaseUrl + '/functions/v1/tom-civic', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cityId, question: 'Oi' }),
    }));
    const result = await request(origin, '64');
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal((await result.json()).city.name, 'Floresta');
    for (const appOrigin of ['https://localhost', 'capacitor://localhost']) {
      const preflight = await handle(new Request(supabaseUrl + '/functions/v1/tom-civic', {
        method: 'OPTIONS', headers: { origin: appOrigin },
      }));
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), appOrigin);
      const answer = await request(appOrigin, '64');
      assert.equal(answer.status, 200);
      assert.equal(answer.headers.get('Access-Control-Allow-Origin'), appOrigin);
      assert.equal((await answer.json()).city.name, 'Floresta');
      assert.equal((await request(appOrigin, '65')).status, 400);
    }
    assert.equal((await request(other, '64')).status, 403);
    assert.equal((await request('capacitor://outro-app', '64')).status, 403);
    assert.equal((await request(origin, '65')).status, 400);
  }
});

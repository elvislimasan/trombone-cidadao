import assert from 'node:assert/strict';
import test from 'node:test';
import { answerTomConversation, createTomInterpreter, lightingPeriodRequest } from '../../supabase/functions/_shared/tomGemini.js';
import { createTomCivic, validateTomQuery, validateTomResultPage } from '../../supabase/functions/_shared/tomCivic.js';

const ask = question => validateTomQuery({ cityId: '64', question });

test('broncas abertas mantêm bairro e situações na listagem e na paginação', async () => {
  const requests = [];
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async url => {
    requests.push(new URL(url).searchParams);
    return Response.json([{ id: crypto.randomUUID(), status: 'pending_resolution' }], { headers: { 'Content-Range': '0-0/1' } });
  } });
  const answer = await answerTomConversation(ask('Quais broncas abertas no Centro?'), null, civic, assert.fail, async () => 'Centro');
  assert.equal(answer.scope.status, 'abertas');
  await civic(validateTomResultPage({ resultSet: answer.resultSets[0], page: 1 }));
  assert.equal(requests.length, 2);
  for (const params of requests) {
    assert.equal(params.get('city_id'), 'eq.64');
    assert.equal(params.get('status'), 'in.(pending,in-progress,pending_resolution)');
    assert.equal(params.get('neighborhood'), 'ilike.Centro');
  }
});

test('perguntas globais sobre campanhas usam o vínculo público de Floresta', async () => {
  let params;
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async url => {
    params = new URL(url).searchParams;
    return Response.json([], { headers: { 'Content-Range': '*/0' } });
  } });
  const answer = await answerTomConversation(ask('Quantas campanhas abertas existem em todas as cidades?'), null, civic, assert.fail);
  assert.match(answer.guidance, /Floresta/);
  assert.equal(params.get('report.city_id'), 'eq.64');
  assert.equal(params.get('report.is_public'), 'eq.true');
  assert.equal(params.get('report.moderation_status'), 'eq.approved');
  assert.equal(params.get('status'), 'eq.open');
});
const previous = { topic: 'lighting', term: '', status: '', from: '', to: '' };
const direct = async query => ({ kind: query.question === 'Qual?' ? 'clarify' : 'search', summary: query.question, period: {}, lighting: {identifiedPoles: 2} });

test('orientações de participação e consultas fora da cidade não geram contagens falsas', async () => {
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'test', fetcher: assert.fail });
  for (const [question, expected] of [
    ['Já fiz o pedido de uma árvore. Como vejo se foi aprovado?', /Meus pedidos/],
    ['Quero assinar um abaixo-assinado. Preciso entrar na minha conta?', /assinar como visitante/],
    ['Onde consulto o telefone de uma farmácia?', /busca de farmácias/],
    ['Quantas ruas cadastradas existem em Recife?', /Não tenho uma contagem confirmada/],
  ]) {
    const result = await answerTomConversation(ask(question), null, civic, assert.fail);
    assert.match(result.summary, expected);
    assert.equal(result.counts, undefined);
  }
});

test('conta ruas por bairro e conserva o filtro de pavimentação', async () => {
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'test', fetcher: async url => {
    const req = new URL(url);
    if (req.pathname.endsWith('/bairros')) return Response.json([{id:12}]);
    assert.equal(req.searchParams.get('bairro_id'),'eq.12');
    assert.equal(req.searchParams.get('status'),'eq.unpaved');
    return Response.json([], {headers:{'Content-Range':'0-0/4'}});
  } });
  const result = await answerTomConversation(ask('Quantas ruas sem pavimentação no bairro Centro?'), null, civic, assert.fail);
  assert.match(result.summary, /4 ruas sem pavimentação no bairro Centro/);
  assert.equal(result.actions[0].to, '/mapa-pavimentacao');
});

test('usa o recorte de petições abertas e compara todas as campanhas elegíveis', async () => {
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'test', fetcher: async url => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('report.city_id'), 'eq.64');
    assert.equal(params.get('status'), 'eq.open');
    return Response.json([{ title: 'Primeira', signatures: [{ count: 3 }] }, { title: 'Segunda', signatures: [{ count: 40 }] }], {headers: {'Content-Range':'0-1/2'}});
  } });
  const scope = { topic: 'peticoes', status: 'abertas', term: '', from: '', to: '' };
  const result = await answerTomConversation(ask('Qual delas tem mais assinaturas?'), scope, civic, assert.fail);
  assert.match(result.summary, /Segunda.*40 assinaturas/);
  assert.equal(result.scope.status, 'abertas');
});

test('compara o início real e mantém o recorte de prazo vencido na pergunta seguinte', async () => {
  const requests = [];
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'test', fetcher: async url => {
    requests.push(new URL(url).searchParams);
    return Response.json([{ id: '12345678-1234-1234-1234-123456789abc', title: 'Escola municipal', start_date: '2020-08-04' }], { headers: { 'Content-Range': '0-0/1' } });
  } });
  const longest = await answerTomConversation(ask('Qual obra com mais tempo de execução?'), null, civic, assert.fail);
  assert.match(longest.summary, /Escola municipal.*04\/08\/2020/);
  assert.equal(requests[0].get('status'), 'eq.in-progress');
  const late = await answerTomConversation(ask('Obras em atraso?'), longest.scope, civic, assert.fail);
  const oldest = await answerTomConversation(ask('Qual a mais antiga?'), late.scope, civic, assert.fail);
  assert.match(oldest.summary, /prazo vencido.*Escola municipal/);
  assert.equal(requests[2].get('expected_end_date'), requests[1].get('expected_end_date'));
  assert.equal(requests[2].get('status'), 'neq.completed');
  for (const params of [requests[0], requests[2]]) {
    assert.equal(params.get('order'), 'start_date.asc,id.asc');
    assert.equal(params.has('and'), false);
  }
});

test('troca o bairro da conversa por uma sigla cadastrada, preservando situação e período', async () => {
  const prior = { ...previous, topic: 'broncas', status: 'pendentes', term: 'Centro', from: '2026-01-01' };
  const result = await answerTomConversation(ask('E no DNER?'), prior, async query => {
    assert.equal(query.registeredArea, 'São Francisco de Assis (DNER)');
    assert.equal(query.from, prior.from);
    assert.match(query.question, /broncas pendentes no bairro DNER/);
    return { kind: 'search', period: {from: query.from, to: ''} };
  }, assert.fail, async term => term === 'DNER' ? 'São Francisco de Assis (DNER)' : null);
  assert.deepEqual(result.scope, {...prior, term:'DNER'});
});

test('pergunta reconhecida não chama IA ou consome orçamento', async () => {
  const answer = await answerTomConversation(ask('Quantos postes apagados?'), null, direct, assert.fail);
  assert.deepEqual(answer.scope, previous);
});

test('continuação do ranking herda os filtros e aceita trocar bairro, categoria, situação e período', async () => {
  const initial = { tool: 'reportInsights', dimension: 'neighborhood', status: '', category: '', area: '', from: '', to: '' };
  const requests = [];
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', anonKey: 'test', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async url => {
      const request = new URL(url);
      if (request.pathname.endsWith('/bairros')) return Response.json([{ name: 'Centro' }]);
      if (request.pathname.endsWith('/categories')) return Response.json([{ id: 'iluminacao' }]);
      requests.push(request.searchParams);
      return Response.json([], { headers: { 'Content-Range': '*/0' } });
    },
  });
  const askAgain = (question, scope) => answerTomConversation(ask(question), scope, civic, assert.fail);
  const local = await askAgain('E no Centro no mês passado?', initial);
  assert.equal(local.scope.dimension, 'category');
  assert.equal(requests[0].get('neighborhood'), 'ilike.Centro');
  assert.equal(requests[0].get('created_at'), 'gte.2026-11-01T00:00:00-03:00');
  const category = await askAgain('E da iluminação?', local.scope);
  assert.equal(requests[1].get('category_id'), 'eq.iluminacao');
  assert.equal(requests[1].get('neighborhood'), 'ilike.Centro');
  const open = await askAgain('Só as abertas', category.scope);
  assert.equal(requests[2].get('status'), 'in.(pending,in-progress,pending_resolution)');
  assert.equal(open.scope.from, '2026-11-01');
  const city = await askAgain('E por bairro?', open.scope);
  assert.equal(city.scope.area, '');
  assert.equal(requests[3].get('category_id'), 'eq.iluminacao');
  assert.equal(requests[3].get('status'), 'in.(pending,in-progress,pending_resolution)');
  assert.equal(requests[3].has('neighborhood'), false);
  const next = await askAgain('E a taxa de resolução?', city.scope);
  assert.equal(next.scope.dimension, 'rate');
  assert.equal(requests[4].get('status'), 'neq.duplicate');
  assert.equal(requests[4].get('created_at'), 'gte.2026-11-01T00:00:00-03:00');
  const unrelated = await askAgain('Como faço para adotar uma árvore?', city.scope);
  assert.equal(unrelated.scope.tool, 'adopt');
  assert.equal(requests.length, 5);
});

test('continuação por período conserva iluminação e bairro em serviços que recebem filtros de data', () => {
  const prior = { ...previous, term: 'São Francisco de Assis (DNER)', from: '2026-12-01' };
  const body = { ...ask('E no mês passado?'), cityId: '64', previousScope: prior };
  assert.deepEqual(lightingPeriodRequest(body, '2027-01-05'), {
    ...body, question: 'Quantos postes apagados no bairro DNER?', from: '2026-12-01', to: '2026-12-31',
  });
  assert.equal(body.question, 'E no mês passado?');
  assert.equal(lightingPeriodRequest({ ...body, from: '2026-02-01' }, '2027-01-05'), null);
  assert.equal(lightingPeriodRequest({ ...body, topic: 'obras' }, '2027-01-05'), null);
  assert.equal(lightingPeriodRequest({ ...body, question: 'Quantas broncas no mês passado?' }, '2027-01-05'), null);
});

test('o recorte mensal de postes conta broncas de cadastro no período que continuam abertas', async () => {
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', anonKey: 'test', now: () => new Date('2026-12-28T12:00:00Z'),
    fetcher: async url => {
      const params = new URL(url).searchParams;
      assert.deepEqual(params.getAll('created_at'), ['gte.2026-11-01T00:00:00-03:00', 'lte.2026-11-30T23:59:59.999999-03:00']);
      assert.equal(params.get('status'), 'in.(pending,in-progress)');
      return Response.json([{ id: '00000000-0000-0000-0000-000000000001', pole_id: 99 }], { headers: { 'Content-Range': '0-0/1' } });
    },
  });
  const response = await answerTomConversation(ask('E também no mês passado?'), previous, civic, assert.fail);
  assert.deepEqual(response.lighting, { identifiedPoles: 1, openReports: 1, unlinkedReports: 0 });
  assert.match(response.summary, /cadastradas no período.*continua aberta/);
  assert.equal(response.scope.topic, 'lighting');
  assert.deepEqual(response.period, { from: '2026-11-01', to: '2026-11-30' });
});

test('continuação usa apenas filtros validados em consulta local', async () => {
  const answer = await answerTomConversation(ask('E no Centro?'), previous, direct, async () => ({
    topic: 'lighting', term: 'Centro', status: '', summary: '900 postes'
  }));
  assert.equal(answer.interpretation, 'gemini');
  assert.match(answer.summary, /bairro Centro/);
  assert.doesNotMatch(answer.summary, /900/);
});

test('orçamento esgotado, erro de transporte e bairro inventado preservam a consulta por regras', async () => {
  const exhausted = createTomInterpreter({ apiKey: 'test', model: 'test', reserve: async () => false, fetcher: assert.fail });
  for (const interpret of [exhausted, async () => { throw Error(); }, async () => ({topic:'lighting', term:'Outro lugar', status:''})]) {
    const answer = await answerTomConversation(ask('E no Centro?'), previous, direct, interpret);
    assert.equal(answer.interpretation, 'rules');
    assert.equal(answer.scope.term, 'Centro');
  }
});

test('ao mudar só o período ou bairro, preserva assunto, situação e data de resolução', async () => {
  const requests = [];
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', anonKey: 'test', now: () => new Date('2027-01-05T12:00:00Z'),
    fetcher: async url => {
      requests.push(new URL(url).searchParams);
      return Response.json([], { headers: { 'Content-Range': '*/0' } });
    },
  });
  const neighborhood = async term => term === 'DNER' ? 'São Francisco de Assis (DNER)' : null;
  const askWithScope = (question, prior) => answerTomConversation(ask(question), prior, civic, assert.fail, neighborhood);
  const start = await askWithScope('Quantas broncas resolvidas no Centro?', null);
  const period = await askWithScope('E no mês passado?', start.scope);
  const changedArea = await askWithScope('E no DNER?', period.scope);
  assert.deepEqual(period.period, { from: '2026-12-01', to: '2026-12-31', basis: 'resolução' });
  assert.deepEqual(changedArea.period, period.period);
  assert.equal(requests[1].get('neighborhood'), 'ilike.Centro');
  assert.match(requests[2].get('or'), /DNER/);
  for (const params of requests.slice(1)) {
    assert.equal(params.get('status'), 'eq.resolved');
    assert.deepEqual(params.getAll('resolved_at'), ['gte.2026-12-01T00:00:00-03:00', 'lte.2026-12-31T23:59:59.999999-03:00']);
  }
  const namedMonth = await askWithScope('E em fevereiro de 2024?', changedArea.scope);
  assert.deepEqual(namedMonth.period, { from: '2024-02-01', to: '2024-02-29', basis: 'resolução' });
  assert.match(requests[3].get('or'), /DNER/);
});

test('plantios usam data de plantio, preservam contexto e indicam indisponibilidade', async () => {
  const requests = [];
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'public', fetcher: async url => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(pathname, '/rest/v1/city_trees');
    assert.equal(searchParams.get('city_id'), 'eq.64');
    assert.equal(searchParams.get('status'), 'neq.planejada');
    requests.push(searchParams.getAll('planted_at'));
    return Response.json([], { headers: { 'Content-Range': '0-0/7' } });
  } });
  const start = await answerTomConversation(ask('Quantas arvores foram plantadas em 2026?'), null, civic, assert.fail);
  assert.match(start.summary, /7 árvores plantadas/);
  await answerTomConversation(ask('E em 2025?'), start.scope, civic, assert.fail);
  assert.deepEqual(requests, ['2026', '2025'].map(year => ['not.is.null', 'gte.' + year + '-01-01', 'lte.' + year + '-12-31']));
  const unavailable = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'public', fetcher: async () => Response.error() });
  assert.equal((await unavailable(ask('Quantas árvores foram plantadas?'))).retryable, true);
});

test('Tom localiza ferramentas públicas, pessoais e de gestão sem consultar registros internos', async () => {
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', anonKey: 'public', fetcher: assert.fail });
  for (const [question, path] of [
    ['Onde ficam minhas patrulhas?', '/minhas-patrulhas'], ['Como funciona a Operação Pipa?', '/operacao-pipa/login'],
    ['Onde vejo os imóveis alugados?', '/imoveis-alugados'], ['Como configurar notificações?', '/settings/notifications'],
    ['Como consultar árvores da comunidade?', '/arvores-da-comunidade'],
  ]) assert.equal((await civic(ask(question))).actions[0].to, path);
});

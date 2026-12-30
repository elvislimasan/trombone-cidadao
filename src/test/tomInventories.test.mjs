import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { answerTomConversation } from '../../supabase/functions/_shared/tomGemini.js';

const ask = (question, civic, prior) => answerTomConversation(validateTomQuery({ cityId: '64', question }), prior, civic, assert.fail);

test('cadastros municipais: cada formulação consulta cidade, fonte, situação e período corretos', async () => {
  const groups = [
    ['rental_properties', 'Quantos', ['imóveis alugados', 'prédios alugados', 'imóveis locados'], { '': {}, ativos: { is_active: 'eq.true' }, inativos: { is_active: 'eq.false' } }],
    ['directory', 'Quantos', ['estabelecimentos', 'cadastros do guia'], { '': { status: 'eq.approved' } }],
    ['city_trees', 'Quantas', ['árvores'], { '': { status: 'in.(saudavel,atencao,risco)' }, saudáveis: { status: 'eq.saudavel' }, 'em risco': { status: 'eq.risco' }, 'em atenção': { status: 'eq.atencao' } }],
  ];
  const periods = [['', '', ''], ['em 2024','2024-01-01','2024-12-31'], ['em 2025','2025-01-01','2025-12-31'],
    ['neste ano','2026-01-01','2026-12-29'], ['no mês passado','2026-11-01','2026-11-30'], ['ontem','2026-12-28','2026-12-28'], ['em agosto de 2026','2026-08-01','2026-08-31']];
  let url;
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', now: () => new Date('2026-12-29T12:00:00Z'), fetcher: async input => {
    url = new URL(input);
    return Response.json([], { headers: { 'Content-Range': '0-0/27' } });
  } });
  const questions = new Set();
  for (const [table, howMany, subjects, statuses] of groups) for (const subject of subjects) for (const [state, fields] of Object.entries(statuses)) {
    for (const [period, from, to] of periods) {
      const noun = [subject, state].filter(Boolean).join(' ');
      for (const wording of [howMany + ' ' + noun, howMany + ' ' + noun + ' existem', howMany + ' ' + noun + ' há em Floresta',
        'Qual o total de ' + noun, 'Qual a quantidade de ' + noun, 'Número de ' + noun, 'Total de ' + noun + ' no município',
        'Quantidade de ' + noun + ' na cidade']) {
        const question = [wording, period].filter(Boolean).join(' ') + '?';
        questions.add(question);
        url = null;
        const answer = await ask(question, civic);
        assert.match(answer.summary, /27/, question);
        assert.equal(url.pathname, '/rest/v1/' + table, question);
        assert.equal(url.searchParams.get('city_id'), 'eq.64', question);
        for (const [field, value] of Object.entries(fields)) assert.equal(url.searchParams.get(field), value, question);
        assert.deepEqual(url.searchParams.getAll('created_at').map(v => v.split('T')[0]), from ? ['gte.' + from, 'lte.' + to] : [], question);
      }
    }
  }
  assert.equal(questions.size, 840);
});

test('a continuação altera só a situação ou o período e rejeita bairros sem filtro disponível', async () => {
  let params;
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async url => {
    params = new URL(url).searchParams;
    return Response.json([], { headers: { 'Content-Range': '*/0' } });
  } });
  const first = await ask('Quantos imóveis alugados ativos em 2025?', civic);
  const next = await ask('E os inativos?', civic, first.scope);
  assert.equal(params.get('is_active'), 'eq.false');
  assert.match(params.get('created_at'), /2025/);
  params = null;
  const criteria = await ask('De onde vem esse número?', civic, next.scope);
  assert.match(criteria.summary, /Cada imóvel cadastrado conta uma vez/);
  assert.equal(params, null);
  await ask('E em 2024?', civic, criteria.scope);
  assert.equal(params.get('is_active'), 'eq.false');
  assert.match(params.get('created_at'), /2024/);
  params = null;
  assert.equal((await ask('Quantos imóveis alugados no Centro?', civic)).kind, 'clarify');
  assert.equal(params, null);
});

test('explica o acesso pessoal ou municipal e reconhece uma mudança explícita de assunto', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  const first = await ask('Onde estão minhas patrulhas?', civic);
  assert.match((await ask('Preciso entrar?', civic, first.scope)).summary, /sua conta/);
  const next = await ask('Onde fica o painel da prefeitura?', civic, first.scope);
  assert.match((await ask('Quem pode acessar?', civic, next.scope)).summary, /conta autorizada/);
});

test('notícias usam a publicação pública e plantio esclarece a diferença para entrega de muda', async () => {
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async url => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(pathname, '/rest/v1/news');
    assert.match(searchParams.get('select'), /news_editorial_sources!inner/);
    assert.equal(searchParams.get('news_editorial_sources.city_id'), 'eq.64');
    return Response.json([{ id: 17, title: 'Exemplo' }]);
  } });
  assert.equal((await ask('Quais as últimas notícias?', civic)).actions[0].to, '/noticias/17');
  assert.equal((await ask('Quais as últimas notícias de Floresta?', civic)).actions[0].to, '/noticias/17');
  assert.match((await ask('Isso inclui mudas entregues?', civic, { tool: 'plantings' })).summary, /data de plantio/);
});

test('oferece perguntas concretas para cada área do guia do Tom', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  for (const topic of ['iluminação', 'obras', 'árvores', 'Câmara', 'transporte', 'participação', 'gestão']) {
    const answer = await ask('O que posso perguntar sobre ' + topic + '?', civic);
    assert.equal(answer.capabilities, true, topic);
    assert.equal(answer.suggestions.length, 3, topic);
  }
});

test('planejamento de plantio: 90 formulações consultam ano previsto e bairro cadastrado', async () => {
  let params;
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', now: () => new Date('2026-12-29T12:00:00Z'), fetcher: async input => {
    const url = new URL(input);
    if (url.pathname.endsWith('/bairros')) return Response.json([{ id: 1, name: 'Centro' }, { id: 2, name: 'Santa Rosa' }]);
    assert.equal(url.pathname, '/rest/v1/city_trees');
    params = url.searchParams;
    return Response.json([], { headers: { 'Content-Range': '0-0/3' } });
  } });
  const questions = new Set();
  for (const prefix of ['Quantas árvores estão previstas', 'Quantos plantios estão planejados', 'Total de árvores programadas', 'Qual o número de árvores planejadas', 'Quantidade de plantios previstos', 'Quantas árvores planejadas']) {
    for (const [phrase, year] of [['para 2027', 2027], ['em 2025', 2025], ['no próximo ano', 2027], ['neste ano', 2026], ['no ano passado', 2025]]) {
      for (const [where, district] of [['', null], ['no Centro', 'eq.1'], ['no bairro Santa Rosa', 'eq.2']]) {
        const question = [prefix, phrase, where].filter(Boolean).join(' ') + '?';
        questions.add(question);
        const answer = await ask(question, civic);
        assert.equal(answer.scope?.tool, 'treePlan', question);
        assert.equal(params.get('planting_year'), 'eq.' + year, question);
        assert.equal(params.get('status'), 'eq.planejada', question);
        assert.equal(params.get('bairro_id'), district, question);
        assert.match(answer.summary, /3 locais/);
      }
    }
  }
  assert.equal(questions.size, 90);
  const start = await ask('Quantas árvores previstas para 2027 no Centro?', civic);
  const confirmed = await ask('Dessas, quantas já foram plantadas?', civic, start.scope);
  assert.equal(confirmed.scope.mode, 'confirmed');
  assert.equal(params.get('planted_at'), 'not.is.null');
  assert.equal(params.get('status'), null);
  assert.equal(params.get('bairro_id'), 'eq.1');
  const previous = await ask('E em 2025?', civic, confirmed.scope);
  assert.equal(previous.scope.year, 2025);
  assert.equal(previous.scope.mode, 'confirmed');
  const city = await ask('E na cidade toda?', civic, previous.scope);
  assert.equal(city.scope.mode, 'confirmed');
  assert.equal(params.get('bairro_id'), null);
  assert.equal(params.get('planting_year'), 'eq.2025');
  assert.equal(params.get('planted_at'), 'not.is.null');
  assert.equal((await ask('E no mês passado?', civic, previous.scope)).kind, 'clarify');
});

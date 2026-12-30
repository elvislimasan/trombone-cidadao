import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomHttp } from '../../supabase/functions/_shared/tomHttp.js';
import { TOM_DEV_HOST, validateTomQuery, validateTomResultPage, planTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { createPilotAI } from '../../supabase/functions/_shared/tomPilotAI.js';

const supabaseUrl = 'https://' + TOM_DEV_HOST;
const id = n => '00000000-0000-0000-0000-' + String(n).padStart(12, '0');
const work = [
  { id: id(1), title: 'Escola', status: 'stalled', total_value: 12.35 },
  { id: id(2), title: 'Praça', status: 'stalled', total_value: 20.15 },
  { id: id(3), title: 'Quadra', status: 'completed', total_value: null },
  { id: id(4), title: 'Mercado', status: 'planned', total_value: 0 },
];
const page = rows => Response.json(rows, { headers: { 'Content-Range': '0-' + (rows.length - 1) + '/' + rows.length } });
function conversation(read, interpret) {
  const handle = createTomHttp({ supabaseUrl, anonKey: 'test', log: () => {}, interpret,
    fetcher: url => read(new URL(url).searchParams, new URL(url).pathname) });
  return async (question, previousScope, filters) => {
    const response = await handle(new Request('https://example.test', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cityId: '64', question, previousScope, ...filters }) }));
    assert.equal(response.status, 200);
    return response.json();
  };
}

test('Tom conserva o conjunto de obras ao trocar de operação e situação', async () => {
  const requests = [];
  const ask = conversation(params => {
    requests.push(params);
    let rows = work.filter(row => !params.has('status') || params.get('status') === 'eq.' + row.status);
    if (params.get('order').startsWith('total_value.desc')) rows = rows.reverse();
    return page(rows);
  });
  const sum = await ask('Qual o investimento em obras em Floresta?');
  assert.equal(sum.workValues.cents, 3250);
  assert.equal(sum.workValues.valued, 3);
  const stalled = await ask('E nas paralisadas?', sum.scope);
  assert.equal(stalled.workValues.total, 2);
  const average = await ask('E a média?', stalled.scope);
  assert.match(average.summary, /16,25/);
  const highest = await ask('Qual delas é a mais cara?', average.scope);
  assert.match(highest.summary, /Praça.*20,15/);
  assert.equal(requests[3].get('status'), 'eq.stalled');
  assert.equal(requests[3].has('and'), false);
  const lowest = await ask('E a mais barata?', highest.scope);
  assert.match(lowest.summary, /Escola.*12,35/);
  assert.equal(lowest.resultSets[0].order, 'lowest');
  const groups = await ask('E por situação?', sum.scope);
  assert.deepEqual(groups.ranking.map(row => row.label), ['Paralisada (2 de 2)', 'Concluída (0 de 1)', 'Prevista (1 de 1)']);
  const share = await ask('Qual o percentual de obras paralisadas?');
  assert.deepEqual(share.share, { count: 2, total: 4 });
  assert.match(share.summary, /50%/);
  const completed = await ask('Só as concluídas?', share.scope);
  assert.match(completed.summary, /25%/);
});

test('preserva o limite financeiro em conversas e páginas e rejeita operadores externos', async () => {
  const requests = [];
  const ask = conversation(params => {
    requests.push(params);
    return page([{ ...work[0], total_value: 2000000 }]);
  });
  const first = await ask('Quais obras estão acima de R$ 1,5 milhão?');
  const resultSet = first.resultSets[0];
  assert.deepEqual(resultSet.price, { op: 'gt', cents: 150000000 });
  await ask('E nas paralisadas?', first.scope);
  await ask('', null, { action: 'results', resultSet, page: 1 });
  assert.equal(requests.length, 3);
  for (const params of requests) assert.equal(params.get('total_value'), 'gt.1500000.00');
  assert.equal(requests[1].get('status'), 'eq.stalled');
  for (const op of ['neq', 'or', 'constructor']) {
    assert.equal(validateTomResultPage({ page: 1, resultSet: { ...resultSet, price: { op, cents: 1 } } }), null);
  }
  assert.equal((await ask('Obras acima de 80% de execução')).kind, 'clarify');
  assert.equal((await ask('Quais obras estão há mais de 3 anos paradas?')).kind, 'clarify');
  const empty = conversation(() => Response.json([], { headers: { 'Content-Range': '*/0' } }));
  const filtered = await empty('E nas paralisadas?', first.scope);
  assert.match(filtered.summary, /0 obras.*Paralisada.*acima de R\$\s*1\.500\.000,00/);
});

test('a duração usa datas de resolução válidas e preserva o filtro da categoria', async () => {
  const calls = [];
  const ask = conversation(params => {
    calls.push(params);
    return page(['2026-06-02', '2026-06-04', null, '2026-05-30'].map((resolved_at, n) =>
      ({ id: id(n), created_at: '2026-06-01', resolved_at })));
  });
  const result = await ask('Qual o tempo médio de resolução das broncas de iluminação em 2026?');
  assert.match(result.summary, /2 dias.*2 de 4/);
  assert.equal(calls[0].get('category_id'), 'eq.iluminacao');
  assert.equal(calls[0].get('status'), 'eq.resolved');
  assert.match(calls[0].get('resolved_at'), /2026-01-01/);
  await ask('E em 2025?', result.scope);
  assert.match(calls[1].get('resolved_at'), /2025-01-01/);
});

test('compara duas janelas distintas e impede confusão entre falha de leitura e zero', async () => {
  const ask = conversation(params => {
    const when = params.get('created_at');
    if (when.includes('2024')) return new Response('', { status: 503 });
    return page(when.includes('2025') ? work.slice(0, 1) : work);
  });
  const result = await ask('Compare o investimento em obras em 2025 e 2026');
  assert.deepEqual(result.comparison.map(item => item.workValues.cents), [1235, 3250]);
  assert.equal((await ask('Compare obras em 2025 e 2025')).kind, 'clarify');
  const unavailable = await ask('Compare o investimento em obras em 2024 e 2025');
  assert.equal(unavailable.retryable, true);
  assert.equal(unavailable.comparison, undefined);
});

test('o Tom usa conceitos públicos nos ambientes oficiais, deduplica chamadas e valida a ferramenta', async () => {
  const question = 'Qual o tempo que levam para dar solução às queixas?';
  const calls = [];
  const settings = { supabaseUrl, apiKey: 'test', reserve: async () => true, fetcher: async (url, options) => {
    calls.push(JSON.parse(options.body).contents[0].parts[0].text);
    const text = JSON.stringify({ topic: 'reportDuration', term: '', status: '', summary: '999 dias' });
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
  } };
  assert.equal(createPilotAI({ ...settings, supabaseUrl: 'https://example.test' }), undefined);
  assert.equal(typeof createPilotAI({ ...settings, supabaseUrl: 'https://mrejgpcxaevooofyenzq.supabase.co' }), 'function');
  assert.equal(createPilotAI({ ...settings, apiKey: '' }), undefined);
  const pilot = createPilotAI(settings);
  for (const sensitive of ['Meu nome é João', 'telefone 12345678', 'user@example.test', 'CPF', 'https://site.test']) {
    assert.equal(await pilot(question + ' ' + sensitive), null);
  }
  assert.equal(calls.length, 0);
  const ask = conversation(() => page([{ id: id(1), created_at: '2026-01-01', resolved_at: '2026-01-03' }]), pilot);
  const [first, second] = await Promise.all([ask(question), ask(question)]);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0]).recorteAnterior, null);
  assert.ok(!calls[0].includes(question));
  assert.equal(first.interpretation, 'gemini');
  assert.match(second.summary, /2 dias/);
  assert.doesNotMatch(second.summary, /999/);
  assert.equal(await pilot('Quantas vias ainda estão sem asfalto?'), null);
  const exhausted = createPilotAI({ ...settings, reserve: async () => false, fetcher: assert.fail });
  assert.equal(await exhausted(question), null);
});

test('formulações de investimento mantêm a operação e o filtro esperado', () => {
  for (const subject of ['obras', 'obras públicas', 'construções', 'reformas']) {
    for (const noun of ['investimento', 'investimento total', 'valor total', 'custo total', 'custo médio', 'valor médio']) {
      for (const intro of ['Qual o', 'Qual é o', 'Quero saber o', 'Me diz o', 'Tom, qual o']) {
        for (const place of ['', 'em Floresta', 'na cidade de Floresta']) {
          for (const [label, status] of [['', null], ['paradas', 'stalled'], ['em andamento', 'in-progress'], ['concluídas', 'completed']]) {
            const question = [intro, noun, 'das', subject, label, place].filter(Boolean).join(' ');
            const plan = planTomQuery(validateTomQuery({ question, cityId: '64' }));
            assert.equal(plan.metric, noun.includes('médio') ? 'average' : 'sum', question);
            assert.equal(plan.status, status, question);
            assert.deepEqual(plan.terms, [], question);
          }
        }
      }
    }
  }
});

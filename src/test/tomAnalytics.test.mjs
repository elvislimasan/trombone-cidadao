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

test('mantém o conjunto entre lista, soma, contagem e prazo vencido', async () => {
  const calls = [];
  const ask = conversation(params => {
    calls.push(params);
    return page(work.slice(0, 2));
  }, assert.fail);
  const first = await ask('Quantas obras estão paradas?');
  const list = await ask('Quais são elas?', first.scope);
  assert.equal(list.items.length, 2);
  const sum = await ask('E o valor total?', list.scope);
  assert.equal(sum.workValues.cents, 3250);
  const count = await ask('E quantas são?', sum.scope);
  assert.equal(count.counts[0].total, 2);
  assert.ok(calls.every(p => p.get('status') === 'eq.stalled'));
  const total = await ask('Qual o investimento total com obras em Floresta?');
  const overdue = await ask('E as atrasadas?', total.scope);
  assert.equal(overdue.scope.metric, 'sum');
  assert.match(calls.at(-1).get('expected_end_date'), /^lt\./);
  assert.equal(calls.at(-1).get('status'), 'neq.completed');
});

test('permite corrigir quantidade para valor e voltar sem perder a situação ou período', async () => {
  const calls = [];
  const ask = conversation(params => {
    calls.push(params);
    return page(work.slice(0, 2));
  });
  const first = await ask('Quantas obras paralisadas em 2025?');
  const prompt = await ask('Não era isso', first.scope);
  const sum = await ask('Não, quero o total em reais', prompt.scope);
  assert.equal(sum.workValues.cents, 3250);
  const count = await ask('Quero a quantidade', sum.scope);
  assert.equal(count.counts[0].total, 2);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(p => p.get('status') === 'eq.stalled' && p.get('created_at').includes('2025-01-01')));
});

test('pede bairro, aceita correção e mantém bairro ao mudar situação', async () => {
  const calls = [];
  const ask = conversation((params, path) => {
    if (path.endsWith('/bairros')) return page([{ name: 'Centro' }]);
    calls.push(params);
    return page([]);
  }, assert.fail);
  const initial = await ask('Quantos postes estão apagados no meu bairro?');
  assert.equal(initial.scope.awaitingArea, true);
  const retry = await ask('Inexistente', initial.scope);
  assert.match(retry.summary, /Não encontrei esse bairro/);
  assert.equal(calls.length, 0);
  const result = await ask('Centro', retry.scope);
  assert.equal(result.scope.topic, 'lighting');
  const open = await ask('Quantas broncas abertas no Centro?');
  const resolved = await ask('E as resolvidas?', open.scope);
  assert.equal(resolved.scope.status, 'resolvidas');
  assert.ok(calls.every(p => p.toString().includes('Centro')));
  assert.equal(calls.at(-1).get('status'), 'eq.resolved');
  const city = await ask('E na cidade toda?', resolved.scope);
  assert.equal(city.scope.status, 'resolvidas');
  assert.equal(city.scope.term, '');
  assert.doesNotMatch(calls.at(-1).toString(), /Centro/);
});

test('Tom cumprimenta sem pesquisar nem chamar IA, mesmo com tema ou ficha selecionada', async () => {
  const ask = conversation(assert.fail, assert.fail);
  const prior = { topic: 'broncas', status: 'abertas', term: 'Centro', from: '', to: '' };
  for (const [text, expected] of [
    ['Oie', 'Oi'], ['Oiê, Tom!', 'Oi'], ['Oiii 👋🏽', 'Oi'], ['Olá!', 'Olá'],
    ['E aí, Tom?', 'Oi'], ['Bom dia, tudo bem?', 'Bom dia'], ['Boa tarde!', 'Boa tarde'],
    ['Oi, boa noite!', 'Boa noite'], ['👋', 'Oi'],
  ]) {
    const answer = await ask(text, prior, { topic: 'broncas' });
    assert.equal(answer.summary, expected + '! Sou o Tom. Como posso ajudar?');
    assert.deepEqual(answer.scope, prior);
    assert.deepEqual(answer.items, []);
  }
  assert.match((await ask('Olá', null, { context: { topic: 'obras', id: id(1) } })).summary, /^Olá!/);
});

test('saudação antes da pergunta preserva a consulta e os alertas', () => {
  for (const question of ['Quantas obras estão paradas?', 'Preciso me identificar?', 'Socorro!', 'E no Centro?']) {
    const parse = text => validateTomQuery({ cityId: '64', question: text });
    assert.deepEqual(parse('Oi, Tom! Tudo bem? ' + question), parse(question));
  }
});

test('ajuda, saudações e localização ausente dispensam consulta aos registros', async () => {
  const ask = conversation(assert.fail, assert.fail);
  for (const text of ['Me ajuda', 'Oi Tom, tudo bem?']) assert.equal((await ask(text)).capabilities, true);
  assert.match((await ask('Obrigado')).summary, /Por nada/);
  assert.match((await ask('Tem alguma obra perto de mim?')).summary, /distância/);
  assert.match((await ask('Quantas broncas tem na minha rua?')).summary, /Qual é o bairro/);
});

test('destaca a baixa cobertura antes da média de resolução', async () => {
  const ask = conversation(() => page([1, 2, 3].map(n => ({
    id: id(n), created_at: '2026-01-01', resolved_at: n === 1 ? '2026-01-03' : null,
  }))));
  const result = await ask('Quanto tempo leva para resolver uma bronca?');
  assert.match(result.summary, /^Só 1 de 3 .*2 dias.*pode não representar/);
});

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
  assert.match(result.summary, /20,15 maior.*sem valor/);
  const year = await ask('Qual o investimento em obras em 2025?');
  const comparison = await ask('Compare com 2026', year.scope);
  assert.deepEqual(comparison.comparison, result.comparison);
  const explain = await ask('Por que subtotal?', comparison.scope);
  assert.match(explain.summary, /fora da soma/);
  const payments = await ask('Isso já foi pago?', explain.scope);
  assert.match(payments.summary, /Não consigo confirmar pagamentos/);
  assert.match(payments.actions[0].to, /floresta\.pe\.gov\.br/);
  assert.equal((await ask('Compare obras em 2025 e 2025')).kind, 'clarify');
  const unavailable = await ask('Compare o investimento em obras em 2024 e 2025');
  assert.equal(unavailable.retryable, true);
  assert.equal(unavailable.comparison, undefined);
});

test('não usa zero para comparar valores ausentes nem períodos futuros', async () => {
  const ask = conversation(params => page(params.get('created_at').includes('2025') ? [work[2]] : work));
  const result = await ask('Compare o investimento em obras em 2024 e 2025');
  assert.match(result.summary, /Faltam valores/);
  assert.doesNotMatch(result.summary, /maior|menor/);
  assert.match((await ask('Compare obras em 2024 e 2099')).summary, /ainda não começou/);
});

test('orienta do mapa ao acompanhamento sem exigir outra descrição do problema', async () => {
  const ask = conversation(() => page([]));
  const lighting = await ask('Quantos postes apagados em Floresta?');
  const next = await ask('O que eu faço?', lighting.scope);
  assert.match(next.summary, /selecione o poste/);
  assert.deepEqual(next.actions.map(action => action.to), ['/mapa', '/mapa?criar_bronca=1']);
  const photo = await ask('Como anexo uma foto?', next.scope);
  assert.equal(photo.scope.usage, 'reportPhoto');
  const identity = await ask('Preciso me identificar?', photo.scope);
  assert.equal(identity.scope.tool, 'reportSubmission');
  const track = await ask('E como acompanho?', identity.scope);
  assert.match(track.guidance, /link privado/);
  assert.equal(track.actions[0].to, '/painel-usuario');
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

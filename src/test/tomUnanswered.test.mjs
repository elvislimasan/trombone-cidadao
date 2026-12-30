import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomHttp } from '../../supabase/functions/_shared/tomHttp.js';
import { unansweredSample } from '../../supabase/functions/_shared/tomUnanswered.js';

const supabaseUrl = 'https://xxdletrjyjajtrmhwzev.supabase.co';

function createHarness(result = () => Response.json([], { headers: { 'Content-Range': '*/0' } }), persistence) {
  const records = [];
  const tasks = [];
  const logs = [];
  const handle = createTomHttp({
    supabaseUrl, anonKey: 'test', fetcher: result,
    recordUnanswered: sample => {
      records.push(sample);
      return persistence?.();
    },
    waitUntil: task => tasks.push(task),
    log: line => logs.push(JSON.parse(line)),
  });
  const request = (question, topic = 'todos', extra = {}) => handle(new Request(supabaseUrl + '/functions/v1/tom-civic', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, topic, cityId: '64', ...extra }),
  }));
  return { records, tasks, logs, request };
}

test('separa contestação de dado e erro de intenção sem copiar os filtros ou a pergunta', async () => {
  const { request, records, tasks, logs } = createHarness(assert.fail);
  const previousScope = { topic: 'obras', status: 'paralisadas', term: 'Nome reservado', metric: 'sum' };
  for (const question of ['Esse valor está errado!', 'Não foi isso que eu perguntei']) {
    const result = await (await request(question, 'todos', { previousScope })).json();
    assert.equal(result.kind, 'clarify');
    assert.equal(result.scope.status, previousScope.status);
    assert.match(result.guidance, question.startsWith('Esse') ? /foi pago/ : /valor total/);
    assert.equal(result.actions[0].to, '/obras-publicas');
    assert.equal(result.review, undefined);
  }
  await Promise.all(tasks);
  assert.deepEqual(records.map(r => r.p_sample), ['revisao dado contestado obras', 'revisao intencao obras']);
  assert.ok(records.every(r => r.p_topic === 'obras' && r.p_reason === 'clarification'));
  assert.doesNotMatch(JSON.stringify([records, logs]), /reservado|perguntei|errado/i);
});

test('guarda termos permitidos de uma busca sem correspondência e sugere uma pergunta direta', async () => {
  const { request, records, tasks } = createHarness();
  const response = await request('Obras Feira do Magno', 'obras');
  const answer = await response.json();
  assert.equal(response.status, 200);
  assert.equal(answer.coverageGap, undefined);
  assert.match(answer.guidance, /Faça uma pergunta direta por vez/);
  assert.match(answer.guidance, /Quantas obras estão paralisadas em Floresta\?/);
  assert.equal(tasks.length, 1);
  await Promise.all(tasks);
  assert.deepEqual(records, [{ p_city_id: 64, p_topic: 'obras', p_reason: 'no_match', p_sample: 'obras feira do …' }]);
});

test('registra pergunta sem cobertura e mantém a resposta se a gravação falhar', async () => {
  const { request, records, tasks, logs } = createHarness(assert.fail, async () => { throw new Error('payload privado'); });
  const response = await request('Quais votações nominais ainda não divulgadas?');
  const answer = await response.json();
  assert.equal(response.status, 200);
  assert.equal(answer.kind, 'unsupported');
  assert.match(answer.guidance, /Faça uma pergunta direta/);
  await Promise.all(tasks);
  assert.equal(records[0].p_reason, 'out_of_scope');
  assert.deepEqual(logs.at(-1), { event: 'tom_unanswered_write_failed' });
});

test('zero válido, conflito de filtros, consultas por ficha e dados indisponíveis ficam fora da captura', async () => {
  const unavailable = createHarness(() => new Response(null, { status: 503 }));
  const empty = createHarness();
  const cases = [
    [empty, 'Quantas obras estão paradas em Floresta?', 'obras'],
    [empty, 'postes apagados', 'todos'],
    [empty, 'obras paradas ontem e hoje', 'obras'],
    [empty, 'obras paradas', 'peticoes'],
    [empty, 'obras feira', 'obras', { context: { topic: 'obras', id: '00000000-0000-0000-0000-000000000001' } }],
    [unavailable, 'obras feira', 'obras'],
  ];
  for (const [harness, question, topic, options] of cases) {
    const response = await harness.request(question, topic, options);
    assert.equal(response.status, 200, question);
    const answer = await response.json();
    assert.doesNotMatch(answer.guidance || '', /Faça uma pergunta direta/, question);
  }
  assert.equal(empty.tasks.length + unavailable.tasks.length, 0);
});

test('registra uma consulta com recorte fora da cobertura atual', async () => {
  const { request, records, tasks } = createHarness(assert.fail);
  const response = await request('Quais bairros têm mais broncas de iluminação e esgoto?', 'broncas');
  const answer = await response.json();
  assert.equal(answer.kind, 'clarify');
  assert.match(answer.guidance, /Quantas broncas de iluminação estão abertas/);
  await Promise.all(tasks);
  assert.equal(records[0].p_reason, 'out_of_scope');
});

test('preserva o assunto e a operação das perguntas de despesas e iluminação', () => {
  for (const [question, sample] of [
    ['Quanto a Prefeitura gasta com aluguéis?', 'quanto a prefeitura gasta com alugueis'],
    ['Qual o número de postes com lâmpada que não funciona em Floresta?', 'qual o numero de postes com lampada que nao funciona em floresta'],
    ['Quantas luminárias públicas deixaram de acender em Floresta?', 'quantas luminarias publicas deixaram de acender em floresta'],
    ['Qual o valor mensal do aluguel da Rua José Alves 85?', 'qual o valor mensal do aluguel da rua …'],
  ]) assert.equal(unansweredSample(question), sample);
  assert.equal(unansweredSample('Minha bronca, moro na Rua Azul'), null);
});

test('pede o recorte que falta sem inventar a despesa municipal', async () => {
  const { request, records, tasks } = createHarness(assert.fail);
  const answer = await (await request('Quanto a Prefeitura gasta com…')).json();
  assert.equal(answer.kind, 'clarify');
  assert.match(answer.summary, /Qual despesa.*período/);
  await Promise.all(tasks);
  assert.equal(records[0].p_sample, 'quanto a prefeitura gasta com');
});

test('remove nomes, números e termos livres e descarta perguntas com contatos e identificadores', () => {
  assert.equal(unansweredSample('Quais obras da Rua Maria das Neves 42?'), 'quais obras da rua … das …');
  assert.equal(unansweredSample('QUAL ÔNIBUS para escola lateral do Centro?'), 'qual onibus para escola … do …');
  assert.equal(unansweredSample('quem é Cláudia Lyra?'), null);
  for (const text of [
    'obras, meu nome é José', 'qual é a escala, me chamo João, no hospital',
    'bronca e a@teste.invalid', 'obras e 123.456.789-01', 'escola https://teste.invalid',
    'transporte, meu endereço é rua azul', 'obras cpf',
  ]) assert.equal(unansweredSample(text), null, text);
  assert.ok(unansweredSample('obra transporte escola '.repeat(15)).length <= 240);
});

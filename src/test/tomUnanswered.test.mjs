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

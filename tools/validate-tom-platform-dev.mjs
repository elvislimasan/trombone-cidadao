// node --env-file=.env tools/validate-tom-platform-dev.mjs
import assert from 'node:assert/strict';

const base = process.env.VITE_SUPABASE_URL;
assert.equal(new URL(base).hostname, 'xxdletrjyjajtrmhwzev.supabase.co');
const key = process.env.VITE_SUPABASE_ANON_KEY;
const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
async function ask(question, previousScope) {
  const response = await fetch(base + '/functions/v1/tom-civic', {
    method: 'POST', headers, body: JSON.stringify({ cityId: '64', question, previousScope }),
  });
  assert.ok(response.ok, question + ' HTTP ' + response.status);
  const answer = await response.json();
  console.log(question, answer.summary, answer.actions.map(action => action.to));
  return answer;
}

for (const [question, status] of [
  ['Qual é o total de ruas mapeadas na cidade?', null],
  ['Quantas ruas sem pavimentação há em Floresta?', 'unpaved'],
]) {
  const filters = new URLSearchParams({ city_id: 'eq.64', select: 'id', limit: 1 });
  if (status) filters.set('status', 'eq.' + status);
  const response = await fetch(base + '/rest/v1/pavement_streets?' + filters, { headers: { ...headers, Prefer: 'count=exact' } });
  assert.ok(response.ok);
  const total = response.headers.get('content-range').split('/')[1];
  assert.match((await ask(question)).summary, new RegExp('\\b' + total + ' ruas'));
}

for (const [question, path] of [
  ['Como saber se a rua da minha casa tem calçamento?', '/mapa-pavimentacao'],
  ['Quero pedir uma muda para plantar no quintal', '/adoteumaarvore?cidade=64&aba=solicitar'],
  ['Onde vejo o andamento do meu pedido de muda?', '/adoteumaarvore?cidade=64&aba=minhas'],
  ['Quais espécies o viveiro tem disponíveis?', '/adoteumaarvore?cidade=64&aba=solicitar'],
  ['Como encontro um projeto de lei?', '/camara/64/materias'],
  ['Onde encontro a lista de vereadores?', '/camara/64/vereadores'],
  ['Qual foi a sessão mais recente da Câmara?', '/camara/64/sessoes/'],
  ['Onde vejo os horários dos ônibus?', '/guia-da-cidade/categoria/'],
  ['Que atrações turísticas há em Floresta?', '/guia-da-cidade/categoria/'],
  ['Como acho o contato de uma loja?', '/guia-da-cidade?cidade=64'],
]) {
  const answer = await ask(question);
  assert.ok(answer.actions.some(action => action.to.startsWith(path)), question);
  assert.ok(!answer.limitation?.includes('temporariamente'), question);
}
const petitions = await ask('Quantas petições abertas existem?');
assert.match(petitions.guidance, /vinculadas a broncas/);
const ranking = await ask('Qual delas tem o maior número de assinaturas?', petitions.scope);
assert.match(ranking.summary, /comparar assinaturas|no topo do recorte/);
const adoption = await ask('Como faço para adotar uma árvore?');
assert.match((await ask('E onde acompanho?', adoption.scope)).actions[0].to, /aba=minhas/);
const session = await ask('Onde consulto a última sessão?');
assert.match((await ask('E o que foi votado?', session.scope)).summary, /resultado publicado|registro oficial/);

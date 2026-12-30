// node --env-file=.env tools/validate-tom-dev.mjs
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const base = process.env.VITE_SUPABASE_URL;
assert.equal(new URL(base).hostname, 'xxdletrjyjajtrmhwzev.supabase.co');
const key = process.env.VITE_SUPABASE_ANON_KEY;
const headers = { apikey: key, Authorization: 'Bearer ' + key };
const reports = { city_id: 'eq.64', is_public: 'eq.true', moderation_status: 'eq.approved', status: 'neq.duplicate' };
const works = { city_id: 'eq.64', is_complete: 'eq.true' };
const today = new Date(Date.now() - 10800000).toISOString().slice(0, 10);

async function ask(question, extra = {}) {
  const start = performance.now();
  const response = await fetch(base + '/functions/v1/tom-civic', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, cityId: '64', ...extra }),
  });
  assert.equal(response.status, 200);
  const answer = await response.json();
  console.log(question, Math.round(performance.now() - start) + ' ms', answer.counts ?? answer.reportTotal ?? answer.total ?? answer.kind);
  return answer;
}

for (const [question, table, filters, order] of [
  ['Quantas broncas pendentes?', 'reports', { ...reports, status: 'eq.pending' }],
  ['Quantas broncas não foram resolvidas?', 'reports', { ...reports, status: 'in.(pending,in-progress,pending_resolution)' }],
  ['Quantas obras previstas?', 'public_works', { ...works, status: 'eq.planned' }],
  ['Quais broncas no bairro Centro?', 'reports', { ...reports, neighborhood: 'ilike.Centro' }],
  ['Quantas broncas no centro?', 'reports', { ...reports, neighborhood: 'ilike.Centro' }],
  ['Quais obras estão atrasadas?', 'public_works', { ...works, expected_end_date: 'lt.' + today, status: 'neq.completed' }],
  ['Quais obras estão mais tempo atrasada?', 'public_works', { ...works, expected_end_date: 'lt.' + today, status: 'neq.completed' }, 'expected_end_date.asc,id.asc'],
  ['Qual obra tem o maior valor?', 'public_works', { ...works, total_value: 'gte.0' }, 'total_value.desc.nullslast,id.asc'],
  ['Quais obras estão em andamento?', 'public_works', { ...works, status: 'eq.in-progress' }],
  ['Quantas broncas foram resolvidas em 2026?', 'reports', { ...reports, status: 'eq.resolved', and: '(resolved_at.gte.2026-01-01T00:00:00-03:00,resolved_at.lt.2027-01-01T00:00:00-03:00)' }],
  ['Quantas obras foram concluídas em 2026?', 'public_works', { ...works, status: 'eq.completed', and: '(end_date.gte.2026-01-01,end_date.lt.2027-01-01)' }],
]) {
  const params = new URLSearchParams({ ...filters, select: 'id', limit: '5', order: order || 'created_at.desc,id.asc' });
  const response = await fetch(base + '/rest/v1/' + table + '?' + params, { headers: { ...headers, Prefer: 'count=exact' } });
  assert.ok(response.ok, question + ' HTTP ' + response.status);
  const total = Number(response.headers.get('Content-Range').split('/')[1]);
  const expected = await response.json();
  const answer = await ask(question);
  assert.equal(answer.reportTotal ?? answer.counts?.[0]?.total, total, question);
  let items = answer.items;
  if (answer.reportInsight && total) {
    const results = await ask(question, { action: 'results', resultSet: answer.resultSets[0], page: 1 });
    assert.equal(results.total, total);
    items = results.items.slice(0, 5);
  }
  assert.deepEqual(items.map(item => item.id), expected.map(item => item.id), question);
  if (total && !order) assert.ok(answer.summary.includes(total.toLocaleString('pt-BR')), question);
}
assert.match((await ask('Como consultar os gastos da prefeitura?')).summary, /Transparência/);
assert.equal((await ask('Tem um buraco perto da escola')).actions[0].to, '/mapa?criar_bronca=1');
assert.equal((await ask('Como acompanhar uma bronca?')).actions[0].to, '/painel-usuario');

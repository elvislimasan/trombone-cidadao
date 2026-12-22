import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { issueAnonymousReportTracking, issueReportMediaAccess, verifyAnonymousReportTracking } from '../../supabase/functions/_shared/reportMediaAccess.js';

const secret = 'test-key';
const id = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const source = readFileSync(new URL('../../supabase/functions/track-anonymous-report/index.ts', import.meta.url), 'utf8')
  .replace(/^import .+\r?\n/gm, '');
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function fixture(report) {
  let handler;
  const filters = [];
  const query = {
    select() { return query; },
    eq(column, value) { filters.push([column, value]); return query; },
    is(column, value) { filters.push([column, value]); return query; },
    async maybeSingle() {
      return { data: filters.every(([column, value]) => report[column] === value) ? report : null };
    },
  };
  new Function('serve', 'createClient', 'Deno', 'verifyAnonymousReportTracking', code)(
    callback => { handler = callback; },
    () => ({ from: () => query }),
    { env: { get: () => secret } },
    verifyAnonymousReportTracking,
  );
  return {
    filters,
    request: token => handler(new Request('https://example.test/track-anonymous-report', {
      method: 'POST', body: JSON.stringify({ reportId: id, token }),
    })),
  };
}

test('consulta privada rejeita protocolo, token de mídia e token de outra bronca antes de consultar dados', async () => {
  const view = fixture({});
  for (const token of ['TROMB-123', await issueReportMediaAccess(id, secret), await issueAnonymousReportTracking(otherId, secret)]) {
    const response = await view.request(token);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
  assert.deepEqual(view.filters, []);
});

test('comprovante permite ler a situação da bronca anônima em moderação', async () => {
  const view = fixture({
    id, is_anonymous: true, author_id: null, is_public: true,
    title: 'Buraco na via', protocol: 'TROMB-123', created_at: '2026-12-18',
    status: 'pending', moderation_status: 'pending_approval', address: 'Endereço reservado',
  });
  const response = await view.request(await issueAnonymousReportTracking(id, secret));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    title: 'Buraco na via', protocol: 'TROMB-123', createdAt: '2026-12-18',
    status: 'pending', moderationStatus: 'pending_approval', published: false,
  });
});

test('comprovante não abre relato de conta que oculta a autoria no feed', async () => {
  const view = fixture({ id, is_anonymous: true, author_id: otherId });
  const response = await view.request(await issueAnonymousReportTracking(id, secret));
  assert.equal(response.status, 404);
});

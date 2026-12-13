import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const origin = 'https://tomeconta.tcepe.tc.br';
const supplierUrl = `${origin}/fornecedor/?codigo=exemplo&tipoCredorPessoa=2`;
const detailPath = '/dados/DetalhesDoFornecedor!detalhesEmpenhosMunicipaisEstaduais';
const source = ts.transpileModule(readFileSync(new URL('../../supabase/functions/scrape-tomeconta-empenho/index.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function importer(fetch) {
  let handle;
  const deno = { env: { get: () => undefined }, createHttpClient: () => null };
  new Function('require', 'exports', 'Deno', 'fetch', source)(
    () => ({ serve: (handler) => { handle = handler; } }), {}, deno, fetch,
  );
  return async (body) => {
    const response = await handle(new Request('http://localhost/import', { method: 'POST', body: JSON.stringify(body) }));
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    return result;
  };
}

function commitmentsPage(number, jurisdiction, total, page, paid = '50,00') {
  return new Response(`
    <table><tr><td>2021</td><td>02/01/2021</td><td>${jurisdiction}</td>
    <td>Construção do museu de Nazaré do Pico</td>
    <td><a href="${detailPath}?despesas.idEmpenho=${number}&amp;despesas.anoRef=2021&amp;despesas.dataEmpenhoFormatada=02%2F01%2F2021">${number}</a></td>
    <td>100,00</td><td>80,00</td><td>${paid}</td></tr></table>
    <input name="resultPage.sizeResult" value="${total}">
    <input name="page" value="${page}">
  `);
}

test('busca no histórico municipal e estadual com a codificação e a paginação do Tome Conta', async () => {
  const calls = [];
  const query = importer(async (url, request) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('Pessoa!principal')) {
      return new Response('<input name="pessoa.cpfcnpj" value="123"><input name="pessoa.nome" value="Construções">', {
        headers: { 'Set-Cookie': 'JSESSIONID=portal; Path=/dados' },
      });
    }
    calls.push(pathname);
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.Cookie, 'JSESSIONID=portal');
    assert.match(request.body, /despesas\.filtroHistorico=Nazar%E9\+do\+Pico/);
    assert.match(request.body, /pessoa\.nome=Constru%E7%F5es/);
    if (pathname === '/dados/EmpenhosMunicipais!pesquisaPaginada') {
      assert.doesNotMatch(request.body, /!next/);
      return commitmentsPage('123', 'Prefeitura', 1, 1);
    }
    assert.equal(pathname, '/dados/EmpenhosEstaduais!pesquisaPaginada');
    const form = new URLSearchParams(request.body);
    if (form.get('action:EmpenhosEstaduais!next') === '>') {
      assert.equal(form.get('page'), '1');
      return commitmentsPage('2021NE000081', 'Secretaria de Turismo', 11, 2);
    }
    return commitmentsPage('2021NE000080', 'Secretaria de Turismo', 11, 1);
  });

  const first = await query({ url: supplierUrl, history: 'Nazaré do Pico' });
  assert.equal(first.has_more, true);
  assert.deepEqual(first.commitments.map((item) => item.commitment_number), ['123', '2021NE000080']);
  assert.equal(first.commitments[1].commitment_history, 'Construção do museu de Nazaré do Pico');
  assert.equal(first.commitments[1].jurisdiction, 'Secretaria de Turismo');
  assert.equal(first.commitments[1].paid_amount, 50);
  assert.equal(new URL(first.commitments[1].portal_link).searchParams.get('despesas.anoRef'), '2021');

  calls.length = 0;
  const second = await query({ url: supplierUrl, history: 'Nazaré do Pico', page: 2 });
  assert.equal(second.has_more, false);
  assert.deepEqual(second.commitments.map((item) => item.commitment_number), ['2021NE000081']);
  assert.equal(calls.length, 3);
});

test('distingue a data publicada da data de fallback nas retenções', async () => {
  const query = importer(async () => new Response(`
    <strong>Total Pago: R$ 110,00</strong>
    <table>
      <tr><th>Descrição</th><th>Data Pagamento</th><th>Valor Pago</th></tr>
      <tr><td>Pagamento</td><td>23/12/2021</td><td>R$ 100,00</td></tr>
      <tr><td>Pagamento - retenção</td><td></td><td>R$ 10,00</td></tr>
    </table>
  `));
  const data = await query({ url: `${origin}${detailPath}?despesas.idEmpenho=2021NE000080` });
  assert.equal(data.reported_paid_amount, 110);
  assert.deepEqual(data.payments.map((row) => [row.opened_at, row.value, row.payment_date_inferred]), [
    ['23-12-2021', 100, false],
    ['23-12-2021', 10, true],
  ]);
});

test('distingue total pago zero de um detalhe em que o portal omite o total', async () => {
  const url = `${origin}${detailPath}?despesas.idEmpenho=2023NE002592`;
  const zero = await importer(async () => new Response('<div>Total Pago: R$ 0,00</div>'))({ url });
  assert.equal(zero.reported_paid_amount, 0);
  assert.deepEqual(zero.payments, []);

  const unavailable = await importer(async () => new Response('<div>Dados indisponíveis</div>'))({ url });
  assert.equal(unavailable.reported_paid_amount, null);
  assert.deepEqual(unavailable.payments, []);
});

test('busca o número nas páginas seguintes e só traz valores pagos positivos quando solicitado', async () => {
  const query = importer(async (url, request) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('Pessoa!principal')) return new Response('<input name="pessoa.cpfcnpj" value="123">');
    if (pathname.includes('EmpenhosMunicipais')) return commitmentsPage('0000337', 'Prefeitura', 1, 1, '0,00');
    const form = new URLSearchParams(request.body);
    if (form.get('action:EmpenhosEstaduais!next')) {
      assert.equal(form.get('page'), '1');
      assert.equal(form.get('perPage'), '100');
      return commitmentsPage('2020NE000095', 'Secretaria de Turismo', 101, 2, '172.029,57');
    }
    return commitmentsPage('2021NE000080', 'Secretaria de Turismo', 101, 1, '-10,00');
  });
  const paid = await query({ url: supplierUrl, paid_only: true });
  assert.deepEqual(paid.commitments.map((item) => item.commitment_number), ['2020NE000095']);

  const exact = await query({ url: supplierUrl, paid_only: true, commitment_number: '2020ne000095' });
  assert.deepEqual(exact.commitments.map((item) => item.paid_amount), [172029.57]);

  const unpaid = await query({ url: supplierUrl, commitment_number: '337' });
  assert.deepEqual(unpaid.commitments.map((item) => [item.commitment_number, item.paid_amount]), [['0000337', 0]]);
});

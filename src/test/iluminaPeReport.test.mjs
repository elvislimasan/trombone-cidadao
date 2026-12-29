import assert from 'node:assert/strict';
import test from 'node:test';
import { buildIluminaPeReport, classifyIluminaPePole, iluminaPeItems, iluminaPeLamps, loadIluminaPeReport } from '../lib/iluminaPeReport.js';
import { TIPOS_DE_PROBLEMA_ILUMINACAO, TIPOS_DE_PROBLEMA_ILUMINACAO_MUNICIPAL, rotuloDoTipoDeProblemaIluminacao } from '../lib/reportCategoryFields.js';
import { buildIluminaPePdf } from '../utils/iluminaPeReportPdf.js';

const pole = (id, extra = {}) => ({ id, identifier: `${id} - S2300${id}`, address: 'Av. Capitão Antônio David, Santa Rosa', lamp_type: null, lamp_power_w: null, lighting_status: 'aceso', is_broken: true, validation_status: 'approved', ...extra });
const request = (id, poleId, items, extra = {}) => ({ id: `r${id}`, protocol: `P-${id}`, status: 'pending', pole_id: poleId, reference_point: `Projeto Ilumina PE; itens ${items}`, address: 'Rua A', neighborhood: 'Centro', ...extra });

test('o tipo Ilumina PE é só da prefeitura', () => {
  assert.ok(!TIPOS_DE_PROBLEMA_ILUMINACAO.some((tipo) => tipo.value === 'ilumina_pe'));
  assert.ok(TIPOS_DE_PROBLEMA_ILUMINACAO_MUNICIPAL.some((tipo) => tipo.value === 'ilumina_pe'));
  assert.equal(TIPOS_DE_PROBLEMA_ILUMINACAO_MUNICIPAL.at(-1).value, 'other');
  assert.equal(rotuloDoTipoDeProblemaIluminacao('ilumina_pe'), 'Ilumina PE (troca por LED)');
});

test('lê os itens da planilha no ponto de referência', () => {
  assert.deepEqual(iluminaPeItems('Projeto Ilumina PE; itens 281, 285'), [281, 285]);
  assert.deepEqual(iluminaPeItems('Projeto Ilumina PE; item 7'), [7]);
  assert.deepEqual(iluminaPeItems('Projeto Ilumina PE; itens 1 e 2'), [1, 2]);
  assert.deepEqual(iluminaPeItems(null), []);
});

const four = 'Troca de 4 lâmpadas de vapor de sódio (potência indicada na planilha: 70 W) por 4 luminárias LED de 150 W cada, conforme o projeto Ilumina PE (item 5 da planilha).';

test('conta as luminárias previstas pela descrição', () => {
  assert.equal(iluminaPeLamps('Troca de lâmpada de vapor de sódio de 70 W por luminária LED de 100 W, conforme o projeto Ilumina PE (item 62 da planilha).'), 1);
  assert.equal(iluminaPeLamps('Troca de lâmpada de vapor de sódio de 70 W por luminária LED de 100 W, conforme o projeto Ilumina PE (itens 29, 30 da planilha).'), 2);
  assert.equal(iluminaPeLamps(four), 4);
  assert.equal(iluminaPeLamps(`Troca de lâmpada de vapor de sódio de 70 W por luminária LED de 100 W, conforme o projeto Ilumina PE (item 3 da planilha).\n\n${four.replace('item 5', 'itens 5, 6')}\n\nConferir a localização em campo.`), 9);
  assert.equal(iluminaPeLamps('', 'Projeto Ilumina PE; itens 1, 2'), 2);
  assert.equal(iluminaPeLamps(null, null), 1);
});

test('só o LED no inventário confirma a troca', () => {
  assert.equal(classifyIluminaPePole(pole(1, { lamp_type: 'Lâmpada LED' })), 'led');
  assert.equal(classifyIluminaPePole(pole(1, { lamp_type: 'Vapor de sódio' })), 'pending');
  assert.equal(classifyIluminaPePole(pole(1)), 'pending');
  assert.equal(classifyIluminaPePole(pole(1, { lamp_type: 'LED', lighting_status: 'removido' })), 'reconcile');
  assert.equal(classifyIluminaPePole(pole(1, { lamp_type: 'LED', validation_status: 'pending' })), 'reconcile');
  assert.equal(classifyIluminaPePole(undefined), 'reconcile');
});

test('junta solicitações por poste e separa os recortes', () => {
  const report = buildIluminaPeReport([
    request(1, 1, '1'), request(2, 2, '2'), request(3, 2, '3'), request(4, 3, '4', { status: 'resolved' }),
    request(5, 4, '5', { description: four }), request(6, null, '6'), request(7, 99, '7'),
  ], [
    pole(1, { lamp_type: 'LED', lamp_power_w: 100 }), pole(2, { lamp_type: 'LED', lamp_power_w: 100 }),
    pole(3, { address: 'Av. Capitão Antônio David, Santa Rosa' }), pole(4, { lamp_type: 'Vapor de sódio', lamp_power_w: 70, lighting_status: 'apagado', address: 'Avenida Capitao Antonio David' }),
  ]);
  assert.equal(report.requests, 7);
  assert.equal(report.items, 7);
  assert.equal(report.poles, 5);
  assert.deepEqual(report.led.map((row) => row.poleId), [1, 2]);
  assert.deepEqual(report.led[1].items, [2, 3]);
  assert.deepEqual(report.pending.map((row) => row.poleId), [3, 4]);
  assert.deepEqual(report.reconcile.map((row) => row.poleId), [99]);
  assert.equal(report.withoutPole.length, 1);
  assert.deepEqual(report.pendingQuality, { noType: 1, otherType: 1, off: 1 });
  assert.equal(report.pending[1].inventory, 'Vapor de sódio, 70 W; apagado');
  assert.deepEqual(report.ledPowers, [['100 W', 2]]);
  assert.deepEqual(report.pendingStreets, [['Av. Capitão Antônio David', 2]]);
  assert.equal(report.resolvedWithoutLed, 1);
  assert.deepEqual(report.lamps, { planned: 10, atLedPoles: 3, atUnconfirmedPoles: 6, withoutPole: 1 });
});

test('consulta só as solicitações Ilumina PE da cidade e do período', async () => {
  const calls = [];
  const builder = (table) => {
    const call = { table, ops: [] };
    calls.push(call);
    const chain = new Proxy({}, { get: (_, op) => op === 'then'
      ? (resolve) => resolve({ data: table === 'reports' ? [request(1, 10, '1')] : [pole(10, { lamp_type: 'LED' })], error: null })
      : (...args) => { call.ops.push([op, ...args]); return chain; } });
    return chain;
  };
  const report = await loadIluminaPeReport({ from: builder }, { cityId: 64, dateFrom: '2026-01-01', dateTo: '2026-12-31' });
  assert.equal(report.led.length, 1);
  const ops = calls[0].ops.map(([op, ...args]) => `${op}:${args.slice(0, 2).join('=')}`);
  for (const expected of ['eq:city_id=64', 'eq:category_id=iluminacao', 'eq:issue_type=ilumina_pe']) assert.ok(ops.includes(expected), expected);
  assert.ok(ops.some((op) => op.startsWith('gte:created_at')) && ops.some((op) => op.startsWith('lt:created_at')));
  assert.ok(calls[1].ops.some(([op, field, ids]) => op === 'in' && field === 'id' && ids.includes(10)));
});

test('gera o PDF com todos os recortes', async () => {
  const report = buildIluminaPeReport([request(1, 1, '1'), request(2, 2, '2'), request(3, 99, '3'), request(4, null, '4'), request(5, null, '5')],
    [pole(1, { lamp_type: 'LED', lamp_power_w: 100 }), pole(2)]);
  const doc = await buildIluminaPePdf({ report, municipality: { nome: 'Prefeitura de Floresta', cidade: { name: 'Floresta', states: { uf: 'PE' } } }, dateFrom: '2026-01-01' });
  assert.ok(doc.getNumberOfPages() >= 1);
  assert.equal(report.poles, 3);
  assert.equal(report.withoutPole.length, 2);
  assert.match(doc.output(), /Postes vinculados sem confirmação de LED/);
  assert.match(doc.output(), /Solicitações sem poste vinculado/);
  assert.doesNotMatch(doc.output(), /Postes sem a troca|Lâmpadas não instaladas/);
  assert.ok(doc.output('arraybuffer').byteLength > 2000);
});

test('encurta o endereço sem repetir cidade, estado e bairro', async () => {
  const { shortAddress } = await import('../utils/iluminaPeReportPdf.js');
  const place = { city: 'Floresta', uf: 'PE' };
  assert.equal(shortAddress('Avenida Capitão Antônio David - Santa Rosa - Floresta - Pernambuco', 'Santa Rosa', place), 'Avenida Capitão Antônio David, Santa Rosa');
  assert.equal(shortAddress('Avenida Deputado Audomar Ferraz - Centro - Floresta-PE - Pernambuco', 'Santa Rosa', place), 'Avenida Deputado Audomar Ferraz, Centro, Santa Rosa');
  assert.equal(shortAddress('Rua Kepler Lafayete - Floresta - Pernambuco', 'Santa Rosa', place), 'Rua Kepler Lafayete, Santa Rosa');
  assert.equal(shortAddress('', 'Centro', place), 'Centro');
});

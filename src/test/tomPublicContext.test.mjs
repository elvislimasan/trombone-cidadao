import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { answerTomConversation } from '../../supabase/functions/_shared/tomGemini.js';

const ask = (question, civic, previous) => answerTomConversation(
  validateTomQuery({ question, cityId: '64' }), previous, civic, () => assert.fail('Consulta já reconhecida'),
);
const asCount = (rows, total = rows.length) => Response.json(rows, { headers: { 'Content-Range': rows.length ? `0-${rows.length - 1}/${total}` : `*/${total}` } });

test('valores dos aluguéis vêm das fichas públicas e distinguem prazo e pagamentos', async () => {
  const calls = [];
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', now: () => new Date('2026-12-29T12:00:00Z'), fetcher: async url => {
      const request = new URL(url);
      calls.push(request);
      assert.equal(request.pathname, '/rest/v1/rental_properties');
      assert.equal(request.searchParams.get('city_id'), 'eq.64');
      assert.equal(request.searchParams.get('is_active'), 'eq.true');
      assert.equal(request.searchParams.get('contracts.is_current'), 'eq.true');
      assert.doesNotMatch(request.searchParams.get('select'), /owner|address/);
      return asCount([
        { id: 'a', title: 'Cozinha Comunitária', contracts: [{ monthly_value: 1434.25, start_date: '2025-02-06', expected_end_date: '2027-05-05' }] },
        { id: 'b', title: 'Garagem', contracts: [{ monthly_value: 3247, start_date: '2025-02-06', expected_end_date: '2026-05-05' }] },
        { id: 'c', title: 'Centro de Reabilitação', contracts: [{ monthly_value: '1640', start_date: '2025-01-01', expected_end_date: null }] },
        { id: 'd', title: 'Unidade sem valor', contracts: [] },
      ]);
    },
  });
  let first;
  for (const question of [
    'Qual os valores de imoveis alugados pela prefeitura?', 'Quanto custam os aluguéis da Prefeitura de Floresta?',
    'Aluguéis prefeitura valores', 'Qual é o aluguel mensal da prefeitura?', 'Quero saber os preços dos prédios locados',
  ]) {
    first = await ask(question, civic);
    assert.match(first.summary, /3 imóveis.*6\.321,25.*1 imóvel.*1\.434,25/, question);
    assert.match(first.limitation, /1 sem valor.*1 com prazo.*1 sem datas/, question);
    assert.deepEqual(first.ranking.map(row => row.label), ['Cozinha Comunitária']);
  }
  const dated = await ask('E só os que estão dentro do prazo?', civic, first.scope);
  assert.equal(dated.scope.mode, 'dated');
  assert.doesNotMatch(dated.summary, /6\.321/);
  const total = await ask('E qual o total?', civic, dated.scope);
  assert.equal(total.summary, dated.summary);
  const expired = await ask('E os vencidos?', civic, first.scope);
  assert.match(expired.summary, /1 imóvel.*3\.247,00.*aditivos/);
  const highest = await ask('Qual o mais caro?', civic, expired.scope);
  assert.equal(highest.ranking[0].label, 'Garagem');
  assert.match((await ask('E o total?', civic, highest.scope)).summary, /3\.247,00/);
  assert.equal((await ask('Qual o mais caro?', civic, dated.scope)).ranking[0].label, 'Cozinha Comunitária');
  assert.match((await ask('Isso já foi pago?', civic, highest.scope)).summary, /pagamentos efetuados/);

  for (const question of ['Quanto a Prefeitura gasta com aluguéis?', 'Quanto a Prefeitura paga por mês com aluguéis?']) {
    const reference = await ask(question, civic);
    assert.match(reference.summary, /valores cadastrados.*pagamentos.*6\.321,25.*1\.434,25/);
    assert.ok(reference.actions.some(action => action.external));
  }
  const requestCount = calls.length;
  for (const question of ['Quanto foi pago?', 'Quanto a prefeitura já pagou em aluguéis de imóveis?']) {
    const paid = await ask(question, civic, first.scope);
    assert.match(paid.summary, /pagamentos efetuados/);
    assert.equal(paid.actions[0].external, true);
  }
  for (const question of ['Quais valores dos imóveis alugados em Cabrobó?', 'Qual o valor dos imóveis alugados no Centro?', 'E em 2025?']) {
    assert.equal((await ask(question, civic, first.scope)).kind, 'clarify', question);
  }
  assert.equal(calls.length, requestCount);
});

test('consulta de aluguéis distingue acervo sem valores de leitura incompleta', async () => {
  for (const count of [0, 1250]) {
    const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async () => asCount([], count) });
    const result = await ask('Qual o valor dos imóveis alugados?', civic);
    assert.equal(Boolean(result.retryable), count > 0);
    assert.match(result.summary, count ? /Não consegui confirmar/ : /não tem imóveis ativos/);
  }
});

test('traz fichas do Guia aprovadas na cidade e entrega contatos só quando solicitados', async () => {
  const requests = [];
  const id = '3f70324c-01e2-49a1-9a52-45770b370702';
  const category = '591c2df8-7823-4b2a-9eb7-b25245dafad0';
  const civic = createTomCivic({ supabaseUrl: 'https://example.test', fetcher: async url => {
    const request = new URL(url);
    requests.push(request);
    if (request.pathname.endsWith('/directory_categories')) return Response.json([{ id: category }]);
    assert.equal(request.pathname, '/rest/v1/directory');
    assert.equal(request.searchParams.get('city_id'), 'eq.64');
    assert.equal(request.searchParams.get('status'), 'eq.approved');
    assert.match(request.searchParams.get('or'), new RegExp(category));
    return asCount([{ id, name: 'Drogaria da Praça', address: 'Rua Principal, 10', phone: '(87) 3412-3456', phones: ['8734123456', 'javascript:fake'] }]);
  } });
  const initial = await ask('Quais farmácias estão cadastradas em Floresta?', civic);
  assert.equal(initial.scope.tool, 'directoryListings');
  assert.match(initial.summary, /1 ficha aprovada/);
  assert.equal(initial.ranking[0].value, 'Rua Principal, 10');
  assert.doesNotMatch(requests[1].searchParams.get('select'), /phone/);
  const contacts = await ask('E os telefones?', civic, initial.scope);
  assert.match(requests[3].searchParams.get('select'), /phone,phones:guide_metadata->phones/);
  assert.equal(contacts.ranking[0].href, '/guia-da-cidade/guia/' + id);
  assert.equal(contacts.ranking[0].value, '8734123456');
  assert.equal((await ask('Quais restaurantes estão abertos agora?', civic)).kind, 'clarify');
  assert.equal(requests.length, 4);
});

test('ajuda de uso segue o fluxo real sem consultar dados pessoais', async () => {
  const civic = createTomCivic({ fetcher: () => assert.fail('Orientação não requer consulta') });
  for (const [question, path, pattern] of [
    ['Minha bronca já foi aprovada, consigo editar?', '/painel-usuario', /edição.*aprovação/i],
    ['Como ativar a localização para registrar uma bronca?', '/mapa?criar_bronca=1', /marque o ponto no mapa/],
    ['Como anexar uma foto na reclamação?', '/mapa?criar_bronca=1', /Tirar Foto/],
    ['Como eu acompanho a bronca que enviei?', '/painel-usuario', /Minhas broncas/],
    ['Como apago uma bronca?', '/painel-usuario', /lixeira/],
    ['Como marcar minha bronca como resolvida?', '/painel-usuario', /Marcar resolvido/],
    ['Como favoritar uma obra pública?', '/obras-publicas', /coração/],
    ['Como vejo o nome completo dos arquivos da obra?', '/obras-publicas', /escolha Lista/],
    ['Como colocar o mapa no satélite?', '/mapa', /camadas/],
    ['Como recupero minha senha?', '/recuperar-senha', /e-mail cadastrado/],
  ]) {
    const answer = await ask(question, civic);
    assert.equal(answer.actions[0]?.to, path, question);
    assert.match(answer.summary, pattern, question);
  }
  const guide = await ask('Como editar minha bronca?', civic);
  assert.equal((await ask('E se já foi aprovada?', civic, guide.scope)).summary, guide.summary);
});

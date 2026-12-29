import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { answerTomConversation } from '../../supabase/functions/_shared/tomGemini.js';

const ask = (text, civic) => answerTomConversation(validateTomQuery({ cityId: '64', question: text }), null, civic, assert.fail);
const destinations = [
  ['/agora', 'radar da cidade', 'avisos da cidade', 'acontecimentos locais'],
  ['/estatisticas', 'estatísticas', 'números da cidade', 'indicadores municipais'],
  ['/noticias', 'notícias', 'noticiário local', 'reportagens da cidade'],
  ['/minhas-patrulhas', 'minhas patrulhas', 'patrulhas que fiz', 'meus percursos de patrulha'],
  ['/rota-do-dia', 'rota do dia', 'percurso de hoje', 'trajeto do dia'],
  ['/colecao', 'coleção', 'colecionáveis', 'itens da minha coleção'],
  ['/minhas-peticoes', 'minhas petições', 'meus abaixo-assinados', 'campanhas que criei'],
  ['/obras-favoritas', 'obras favoritas', 'obras salvas', 'obras que favoritei'],
  ['/salvos-outros', 'itens salvos', 'publicações salvas', 'conteúdos que salvei'],
  ['/settings/notifications', 'notificações', 'avisos da minha conta', 'alertas do meu perfil'],
  ['/seguindo', 'quem sigo', 'seguindo', 'perfis que acompanho'],
  ['/recuperar-senha', 'recuperar senha', 'recuperação de senha', 'redefinir minha senha'],
  ['/painel-usuario', 'painel do usuário', 'minhas broncas', 'broncas que registrei'],
  ['/imoveis-alugados', 'imóveis alugados', 'aluguéis da prefeitura', 'prédios alugados pela prefeitura'],
  ['/arvores-da-comunidade', 'árvores da comunidade', 'árvore comunitária', 'árvores dos moradores'],
  ['/mapa-arborizacao', 'mapa de árvores', 'inventário de árvores', 'inventário arbóreo'],
];

test('288 formulações de navegação devolvem uma orientação e o link correto', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  const questions = new Set();
  for (const [path, ...names] of destinations) for (const name of names) {
    for (const question of [name + '?', 'Onde encontro a opção “' + name + '”?', 'Quero saber sobre ' + name,
      'Pode explicar como funciona “' + name + '”?', 'Onde fica ' + name + ' no aplicativo?', 'Preciso de ajuda com ' + name]) {
      questions.add(question);
      const answer = await ask(question, civic);
      assert.equal(answer.actions[0]?.to, path, question);
      assert.ok(answer.summary, question);
    }
  }
  assert.equal(questions.size, 288);
});

test('896 perguntas combinando assunto, situação, período e operação consultam o recorte correto', async () => {
  const dates = [
    ['em 2026', '2026-01-01', '2026-12-31'], ['no mês passado', '2026-11-01', '2026-11-30'],
    ['em outubro de 2025', '2025-10-01', '2025-10-31'], ['ontem', '2026-12-28', '2026-12-28'],
  ];
  const categories = { iluminação: 'iluminacao', buracos: 'buracos', esgoto: 'esgoto', limpeza: 'limpeza',
    poda: 'poda', 'vazamento de água': 'vazamento-de-agua', segurança: 'seguranca' };
  const statuses = { pendentes: 'eq.pending', resolvidas: 'eq.resolved', abertas: 'in.(pending,in-progress,pending_resolution)', 'em andamento': 'eq.in-progress' };
  let filters;
  const civic = createTomCivic({ supabaseUrl: 'https://example.invalid', now: () => new Date('2026-12-29T12:00:00Z'), fetcher: async url => {
    const request = new URL(url);
    if (request.pathname.endsWith('/bairros')) return Response.json([{ name: 'Centro' }]);
    assert.equal(request.pathname, '/rest/v1/reports');
    filters = request.searchParams;
    return Response.json([{ id: '00000000-0000-0000-0000-000000000001', neighborhood: 'Centro' }], { headers: { 'Content-Range': '0-0/1' } });
  } });
  const questions = new Set();
  for (const [category, id] of Object.entries(categories)) for (const [status, filter] of Object.entries(statuses)) {
    for (const [period, from, to] of dates) {
      const subject = 'broncas ' + status + ' de ' + category + ' ' + period;
      for (const [dimension, prefix] of [
        ['count', 'Quantas '], ['count', 'Me diz quantas '], ['count', 'Você sabe o total de '],
        ['count', 'Gostaria de saber a quantidade de '], ['neighborhood', 'Qual bairro tem mais '],
        ['neighborhood', 'Em quais bairros se concentram mais '], ['neighborhood', 'Mostre o ranking dos bairros por '],
        ['neighborhood', 'Pode me mostrar os bairros com maior número de '],
      ]) {
        const question = prefix + subject + '?';
        questions.add(question);
        filters = null;
        const answer = await ask(question, civic);
        assert.equal(answer.scope?.dimension, dimension, question);
        assert.equal(filters?.get('category_id'), 'eq.' + id, question);
        assert.equal(filters.get('status'), filter, question);
        assert.equal(filters.get('city_id'), 'eq.64', question);
        const dateColumn = status === 'resolvidas' ? 'resolved_at' : 'created_at';
        assert.deepEqual(filters.getAll(dateColumn).map(value => value.split('T')[0]), ['gte.' + from, 'lte.' + to], question);
        assert.equal(answer.resultSets[0].total, 1, question);
        if (dimension === 'neighborhood') assert.equal(answer.ranking[0].label, 'Centro', question);
      }
    }
  }
  assert.equal(questions.size, 896);
});

test('formas conversacionais preservam os limites da consulta', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  for (const question of [
    'Em quais bairros há mais broncas em Recife?',
    'Pode me mostrar os bairros com mais broncas de iluminação e esgoto?',
    'Me diz quantas broncas pendentes de iluminação ontem e no mês passado?',
  ]) {
    const answer = await ask(question, civic);
    assert.equal(answer.kind, 'clarify', question);
    assert.equal(answer.resultSets, undefined);
  }
});

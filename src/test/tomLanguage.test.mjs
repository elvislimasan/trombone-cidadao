import test from 'node:test';
import assert from 'node:assert/strict';
import { planTomQuery, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';

const cases = [
  ['plantings', 'Quantas árvores foram plantadas em 2026?', 'Quantas arvores foram plantadas em 2026?', 'Qtas arvores foram plantdas em 2026?', 'Quantas arvoers foram plantadas em 2026?'],
  ['reportInsights/neighborhood', 'Quais bairros têm mais broncas?', 'Onde a população mais reclama?', 'Quais barros têm mais broncas?', 'Quais bairros têm mais brnocas?'],
  ['lightingCount', 'Quantos postes estão apagados?', 'Quantas lâmpadas queimadas?', 'Qtos postes estao apagdos?', 'Quantas lampdas queimadas?'],
  ['sessions', 'O que foi votado na última sessão?', 'Quando foi a sessao da Camara?', 'O que foi votado na última secao da camara?', 'Quando foi a sesao da Câmara?'],
  ['members', 'Quem são os vereadores?', 'Quais parlamentares estão em atividade?', 'Quem são os veradores?', 'Quais os vereadorees?'],
  ['transport', 'Quais os horários dos ônibus?', 'Onde vejo as lotações?', 'Onde vejo o trasnporte?', 'Qual o horário do onibsu?'],
  ['streets', 'Quantas ruas são pavimentadas?', 'Onde vejo o mapa de pavimentação?', 'Onde fica o mapa de pavimentacoa?', 'Como ver as ruas pavimnetadas?'],
  ['species', 'Quais espécies de mudas estão disponíveis?', 'Quais mudas estão no catálogo?', 'Quais especies de mduas estão disponíveis?', 'Quais mudas estão no catalgoo?'],
  ['directory', 'Onde procurar farmácias?', 'Como consultar o comércio?', 'Onde procurar framacias?', 'Como consultar os estabelecimetnos?'],
  ['tourism', 'Quais são as atrações turísticas?', 'Onde encontro informações de turismo?', 'Quais os pontos turisitcos?', 'Onde vejo o turimso?'],
  ['/missoes', 'Onde vejo minhas missões?', 'Como funciona uma missão?', 'Onde vejo minhas missose?', 'Como funciona uma misao?'],
  ['/minhas-patrulhas', 'Onde vejo minhas patrulhas?', 'Cadê o histórico de patrulhas?', 'Onde vejo minhas patrulahs?', 'Cade o historico de patrulhsa?'],
  ['/noticias', 'Onde leio as notícias?', 'Como acessar o jornal da cidade?', 'Onde leio as noticisa?'],
  ['latestNews', 'Tem noticais recentes?'],
  ['/estatisticas', 'Onde vejo as estatísticas?', 'Quais os indicadores da cidade?', 'Onde vejo as estatisitcas?', 'Cadê as estatistcas?'],
  ['/settings/notifications', 'Como configurar notificações?', 'Onde ficam as notificacoes?', 'Como configurar notifcacoes?', 'Onde ficam as notificaoes?'],
  ['/imoveis-alugados', 'Onde vejo imóveis alugados?', 'Onde vejo os aluguéis da prefeitura?', 'Onde vejo imvoeis alugados?', 'Tem imóveis alugdaos?'],
  ['/favoritos', 'Onde vejo meus favoritos?', 'Como acessar as favoritas?', 'Onde vejo meus favortios?', 'Como acessar as favoritsa?'],
  ['/seja-embaixador', 'Como ser embaixador?', 'Onde vejo o programa de embaixadores?', 'Como ser embaxador?', 'Como virar embaixaodr?'],
  ['/contato', 'Como falar com a equipe?', 'Onde fica o suporte?', 'Como entrar em conttao?', 'Onde fica o supotre?'],
  ['/operacao-pipa/login', 'Como funciona a Operação Pipa?', 'Onde fica o acesso dos pipeiros?', 'Como funciona a operacoa pipa?', 'Onde fica o acesso dos piepiros?'],
];

test('reconhece formulações de 20 intenções do piloto', () => {
  const failures = [];
  for (const [expected, ...phrases] of cases) for (const question of phrases) {
    const plan = planTomQuery(validateTomQuery({ cityId: '64', question }));
    const actual = plan.tool || (plan.insight ? plan.kind + '/' + plan.insight.dimension : plan.kind);
    if (expected !== actual) failures.push(question);
  }
  assert.deepEqual(failures, [], 'Falhas de reconhecimento: ' + failures.length + '/80');
});


test('preserva títulos, nomes de lugar, identificadores e palavras válidas', () => {
  for (const question of [
    'Obras na Rua dos Barros?', 'Quantos potes foram entregues?', 'Consultar “Projeto Turimso”',
    'Buscar https://example.org/noticisa', 'Protocolo broncs_2026', 'O que diz a seção da lei?',
  ]) assert.equal(validateTomQuery({ cityId: '64', question }).question, question);
});

test('variações produzem a mesma contagem e mantêm o contexto nas continuações', async () => {
  const { createTomCivic } = await import('../../supabase/functions/_shared/tomCivic.js');
  const { answerTomConversation } = await import('../../supabase/functions/_shared/tomGemini.js');
  const periods = [];
  const civic = createTomCivic({ now: () => new Date('2026-12-29T12:00:00Z'), supabaseUrl: 'https://example.test', anonKey: 'public',
    fetcher: async url => {
      const request = new URL(url);
      assert.equal(request.pathname, '/rest/v1/city_trees');
      periods.push(request.searchParams.getAll('planted_at'));
      return Response.json([], { headers: { 'Content-Range': '0-0/12' } });
    },
  });
  const ask = (question, previous) => answerTomConversation(validateTomQuery({ cityId: '64', question }), previous, civic, assert.fail);
  const first = await ask('Qtas arvoers foram plantdas em 2026?');
  const next = await ask('E no mes pasasdo?', first.scope);
  assert.match(first.summary, /12 árvores plantadas/);
  assert.match(next.summary, /12 árvores plantadas/);
  assert.deepEqual(periods[1], ['not.is.null', 'gte.2026-11-01', 'lte.2026-11-30']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createTomCivic, planTomQuery, validateTomQuery } from '../../supabase/functions/_shared/tomCivic.js';
import { answerTomConversation } from '../../supabase/functions/_shared/tomGemini.js';

const query = question => validateTomQuery({ cityId: '64', question });
const questionFrom = (...parts) => parts.filter(Boolean).join(' ') + '?';
const extended = process.env.TOM_EXTENDED_LANGUAGE_TESTS === '1';

test('interpreta as formulações de obras, broncas e registro anônimo', t => {
  const seen = new Set();
  let tested = 0;
  const planFor = question => {
    if (seen.has(question)) assert.fail('Formulação repetida no grupo: ' + question);
    seen.add(question);
    tested++;
    return planTomQuery(query(question));
  };
  const months = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
  const monthPeriods = years => years.flatMap(year => months.map(month => `em ${month} de ${year}`));
  const workPeriods = ['', 'ontem', 'no mês passado', 'nos últimos 15 dias',
    ...monthPeriods(extended ? [2023, 2024, 2025, 2026] : [2025, 2026])];
  const workPlaces = ['', 'em Floresta', 'na cidade de Floresta'];
  const workIntros = ['', 'Quantas', 'Me diz quantas', 'Qual é o total de', 'Queria saber quantas'];
  if (extended) {
    workPlaces.push('no município de Floresta');
    workIntros.push('Quero saber quantas', 'Pode me mostrar quantas', 'Qual é a quantidade de');
  }
  const workStatuses = {
    stalled: ['paradas', 'paralisadas', 'interrompidas', 'suspensas', 'sem avanço', 'sem sair do lugar', 'empacadas'],
    'in-progress': ['em execução', 'em andamento', 'andando', 'em curso'],
    completed: ['concluídas', 'terminadas', 'finalizadas'],
    unfinished: ['inacabadas', 'incompletas'],
    planned: ['previstas', 'programadas', 'planejadas'],
    tendered: ['licitadas'],
  };
  for (const [status, names] of Object.entries(workStatuses)) for (const name of names) {
    for (const subject of ['obras', 'construções', 'reformas']) {
      // A combinação de assunto e situação distingue os grupos de obras.
      seen.clear();
      const phrases = [`${subject} ${name}`, `${name} ${subject}`, `${subject} que estão ${name}`, `${subject} ainda ${name}`];
      for (const phrase of phrases) for (const period of workPeriods) {
        for (const place of workPlaces) {
          for (const intro of workIntros) {
            const question = questionFrom(intro, phrase, place, period);
            const plan = planFor(question);
            if (plan.kind !== 'search' || plan.topics.length !== 1 || plan.topics[0] !== 'obras'
                || plan.status !== status || plan.terms.length !== 0) assert.fail(`${question} → ${JSON.stringify(plan)}`);
          }
        }
      }
    }
  }

  const categories = {
    iluminacao: ['iluminação pública', 'lâmpadas'],
    buracos: ['buracos', 'buraco'],
    esgoto: ['esgoto', 'esgotos'],
    limpeza: ['limpeza urbana', 'entulho'],
    poda: ['poda de árvore', 'arborização'],
    'vazamento-de-agua': ['vazamento de água', 'vazamentos'],
    seguranca: ['segurança pública', 'segurança'],
  };
  const reportStatuses = {
    pending: 'pendentes', 'in-progress': 'em andamento', pending_resolution: 'aguardando confirmação',
    resolved: 'resolvidas', open: 'sem resolução',
  };
  const reportPeriods = new Set(['', 'ontem', 'no mês passado', 'em 2025', 'hoje', 'nos últimos 7 dias', 'em março de 2026', 'no ano passado']);
  const reportIntros = ['', 'Total', 'Me diz quantas', 'Gostaria de saber o número de'];
  if (extended) {
    for (const period of monthPeriods([2020, 2021, 2022, 2023, 2024, 2025, 2026])) reportPeriods.add(period);
    for (const days of [14, 30, 60, 90, 180]) reportPeriods.add(`nos últimos ${days} dias`);
    reportIntros.push('Qual é o total de', 'Quero saber quantas');
  }
  for (const [category, names] of Object.entries(categories)) for (const name of names) {
    for (const [status, state] of Object.entries(reportStatuses)) {
      for (const subject of ['broncas', 'reclamações', 'ocorrências', 'denúncias', 'chamados']) {
        // O assunto, a situação e a categoria distinguem os grupos de broncas.
        seen.clear();
        const phrases = [`${subject} ${state} de ${name}`, `${subject} de ${name} ${state}`, `${name} — ${subject} ${state}`];
        for (const phrase of phrases) for (const period of reportPeriods) {
          for (const intro of reportIntros) {
            const question = questionFrom(intro, phrase, period);
            const plan = planFor(question);
            if (plan.kind !== 'reportInsights' || plan.insight.dimension !== 'count' || plan.insight.category !== category
                || plan.insight.status !== status || plan.insight.unsupported || plan.insight.area) assert.fail(`${question} → ${JSON.stringify(plan)}`);
          }
        }
      }
    }
  }

  seen.clear();
  for (const verb of ['cadastrar', 'enviar', 'fazer', 'registrar', 'mandar', 'abrir']) {
    for (const subject of ['uma bronca', 'uma reclamação', 'uma ocorrência', 'uma denúncia', 'um chamado']) {
      for (const method of ['me identificar', 'informar meu CPF', 'fazer login', 'criar conta', 'passar meus dados', 'dar meu nome']) {
        for (const question of [
          `Preciso ${method} pra ${verb} ${subject}?`,
          `Para ${verb} ${subject} tenho que ${method}?`,
          `Dá para ${verb} ${subject} sem ${method}?`,
          `É obrigatório ${method} para ${verb} ${subject}?`,
          `Posso ${verb} ${subject} sem ${method}?`,
        ]) assert.equal(planFor(question).kind, 'reportIdentity', question);
      }
    }
  }
  assert.ok(tested >= (extended ? 1_000_000 : 100_000));
  t.diagnostic(`${tested.toLocaleString('pt-BR')} formulações distintas verificadas localmente`);
});

test('entende expressões sobre lâmpadas sem funcionar e consulta o mapa sem chamar IA', async () => {
  const paths = [];
  const civic = createTomCivic({ supabaseUrl: 'https://example.invalid', fetcher: async input => {
    const url = new URL(input);
    paths.push(url.pathname);
    assert.equal(url.searchParams.get('city_id'), 'eq.64');
    assert.equal(url.searchParams.get('issue_type'), 'eq.lamp_off');
    return Response.json([], { headers: { 'Content-Range': '*/0' } });
  } });
  for (const question of [
    'Quantas luminárias públicas deixaram de acender em Floresta?',
    'Qual o número de postes com lâmpada que não funciona em Floresta?',
    'Postes sem luz',
    'Quantos pontos de iluminação estão apagados?',
  ]) {
    const answer = await answerTomConversation(query(question), null, civic, assert.fail);
    assert.equal(answer.lighting?.identifiedPoles, 0, question);
  }
  assert.deepEqual(paths, Array(4).fill('/rest/v1/reports'));
  assert.equal(planTomQuery(query('Como registrar uma bronca de postes apagados?')).kind, 'report');
});

test('orienta sobre denúncia anônima e entende uma pergunta curta sobre conta', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  const start = await answerTomConversation(query('Preciso me identificar pra cadastrar uma reclamação?'), null, civic, assert.fail);
  assert.equal(start.kind, 'guide');
  assert.equal(start.actions[0].to, '/mapa?criar_bronca=1');
  assert.match(start.summary, /anonimamente sem criar conta/);
  const follow = await answerTomConversation(query('E sem conta?'), start.scope, civic, assert.fail);
  assert.equal(follow.summary, start.summary);
  const indirect = await answerTomConversation(query('Dá pra reclamar sem dizer quem eu sou?'), null, civic, assert.fail);
  assert.equal(indirect.summary, start.summary);
  assert.equal(planTomQuery(query('Como consultar as broncas cadastradas?')).kind, 'guide');
});

test('obras paradas consultam a situação publicada e preservam o período ao trocar de situação', async () => {
  const filters = [];
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', now: () => new Date('2026-12-29T12:00:00Z'),
    fetcher: async url => {
      const request = new URL(url);
      assert.equal(request.pathname, '/rest/v1/public_works');
      filters.push(request.searchParams);
      return Response.json([], { headers: { 'Content-Range': '*/0' } });
    },
  });
  const ask = (question, prior) => answerTomConversation(query(question), prior, civic, assert.fail);
  const start = await ask('Quantas obras estão paradas em Floresta?');
  assert.match(start.summary, /0 obras .*Paralisada/);
  assert.equal(filters[0].get('city_id'), 'eq.64');
  assert.equal(filters[0].get('status'), 'eq.stalled');
  assert.equal(filters[0].has('and'), false);
  const period = await ask('E no mês passado?', start.scope);
  const completed = await ask('Só as concluídas?', period.scope);
  assert.equal(completed.scope.status, 'concluídas');
  assert.equal(filters[2].get('status'), 'eq.completed');
  assert.deepEqual(filters[2].getAll('end_date').map(date => date.slice(0, 14)), ['gte.2026-11-01', 'lte.2026-11-30']);
  assert.equal(filters[2].has('created_at'), false);
  assert.equal(planTomQuery(query('postes apagados')).kind, 'lightingCount');
  assert.equal(planTomQuery(query('obras que não estão paradas')).kind, 'clarify');
  assert.deepEqual(planTomQuery(query('qtas obras tão paralizadas?')).terms, []);
});

test('soma os valores públicos das obras de todo o recorte e indica fichas sem valor', async () => {
  const rows = [10.21, 0, 0.09, null, 15, 20, 100.05].map((total_value, index) => ({
    id: `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`,
    title: `Obra ${index + 1}`, status: 'completed', total_value,
  }));
  const requests = [];
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test', now: () => new Date('2026-12-29T12:00:00Z'),
    fetcher: async url => {
      const { pathname, searchParams } = new URL(url);
      assert.equal(pathname, '/rest/v1/public_works');
      assert.equal(searchParams.get('city_id'), 'eq.64');
      assert.equal(searchParams.get('is_complete'), 'eq.true');
      requests.push(searchParams);
      return searchParams.has('id') ? Response.json(rows.slice(5))
        : Response.json(rows.slice(0, 5), { headers: { 'Content-Range': '0-4/7' } });
    },
  });
  const ask = (question, prior) => answerTomConversation(query(question), prior, civic, assert.fail);
  const answer = await ask('Qual o investimento total com obras em floresta?');
  assert.match(answer.summary, /subtotal.*R\$\s*145,35/);
  assert.match(answer.summary, /6 de 7 fichas. 1 ficha está sem valor/);
  assert.match(answer.limitation, /pagamentos efetivos/);
  assert.equal(answer.resultSets[0].total, 7);
  assert.equal(requests[0].has('and'), false);
  assert.equal(requests[1].get('id'), 'gt.' + rows[4].id);

  await ask('Qual o valor total das obras concluídas no mês passado em Floresta?');
  assert.equal(requests[2].get('status'), 'eq.completed');
  assert.deepEqual(requests[2].getAll('end_date'), ['gte.2026-11-01', 'lte.2026-11-30']);
  assert.equal(requests[2].has('and'), false);

  const dated = await ask('E no mês passado?', answer.scope);
  assert.match(dated.summary, /subtotal.*R\$\s*145,35/);
  assert.deepEqual(requests[4].getAll('created_at').map(date => date.slice(0, 14)), ['gte.2026-11-01', 'lte.2026-11-30']);
  const completed = await ask('Só as concluídas?', dated.scope);
  assert.match(completed.summary, /subtotal.*R\$\s*145,35/);
  assert.equal(requests[6].get('status'), 'eq.completed');
  assert.deepEqual(requests[6].getAll('end_date'), ['gte.2026-11-01', 'lte.2026-11-30']);

  assert.equal(planTomQuery(query('Quanto a prefeitura pagou pelas obras em Floresta?')).kind, 'unsupported');
  assert.equal(planTomQuery(query('Qual o investimento total com obras em Recife?')).kind, 'clarify');
  assert.equal(planTomQuery(query('Quantas obras tem em Floresta?')).kind, 'search');
});

test('uma leitura incompleta das obras não é apresentada como subtotal', async () => {
  const civic = createTomCivic({
    supabaseUrl: 'https://example.test',
    fetcher: async () => Response.json([], { headers: { 'Content-Range': '*/2' } }),
  });
  const answer = await civic(query('Qual o investimento total com obras em Floresta?'));
  assert.equal(answer.retryable, true);
  assert.match(answer.summary, /Não consegui confirmar a soma/);
});

test('classificação semântica pode selecionar orientação, e a resposta vem do fluxo cadastrado', async () => {
  const civic = createTomCivic({ fetcher: assert.fail });
  const answer = await answerTomConversation(query('A plataforma exige que eu revele minha identidade?'), null, civic, async () => ({
    topic: 'reportIdentity', status: '', term: '', summary: 'Texto do modelo',
  }));
  assert.equal(answer.interpretation, 'gemini');
  assert.match(answer.summary, /anonimamente sem criar conta/);
  assert.equal(answer.actions[0].to, '/mapa?criar_bronca=1');
});

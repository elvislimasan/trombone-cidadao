import { workMetric, workQuestions, validPrice, priceLabel } from './tomWorkMetrics.js';
import { listSelection, publicSearchFollowup } from './tomPublicSearch.js';
import { needsTomLocation, neighborhoodIn, planTomQuery, validateTomQuery } from './tomCivic.js';
import { periodContinuation, tomPeriod, tomToday } from './tomPeriods.js';
import { reportInsightContinuation } from './tomReportInsights.js';
import { knowledgeFollowup } from './tomKnowledge.js';
import { inventoryFollowup } from './tomInventories.js';
import { treePlanFollowup } from './tomTreePlan.js';
import { isReportIdentityFollowup, workStatusOnly } from './tomLanguage.js';
import { rentalValueFollowup } from './tomRentalValues.js';
import { usageFollowup } from './tomUsage.js';
import { directoryListingsFollowup } from './tomDirectoryListings.js';
import { reviewPrompt } from './tomReview.js';

const topics = { lighting: 'Quantos postes apagados', obras: 'Quais obras', broncas: 'Quais broncas', peticoes: 'Quais petições' };
const scopeSubject = scope => workQuestions[scope.metric] || topics[scope.topic];
const scopePrice = scope => scope.price && priceLabel(scope.price);
const statuses = {
  lighting: [], obras: ['previstas', 'licitadas', 'em andamento', 'paralisadas', 'inacabadas', 'concluídas'],
  broncas: ['abertas', 'pendentes', 'em andamento', 'resolvidas', 'não resolvidas'], peticoes: ['abertas', 'encerradas'],
};
const statusWords = { planned: 'previstas', tendered: 'licitadas', 'in-progress': 'em andamento', stalled: 'paralisadas', unfinished: 'inacabadas', completed: 'concluídas', pending: 'pendentes', resolved: 'resolvidas', open: 'abertas', closed: 'encerradas' };
const norm = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const safeTerm = value => typeof value === 'string' && value.length <= 80 && /^[\p{L}\p{M}\d '’()-]*$/u.test(value);
const identityQuestion = 'Preciso me identificar para enviar uma bronca?';
const reportGuideTopics = ['todos', 'broncas', 'guia'];

function validScope(value) {
  return typeof value?.topic === 'string' && Object.hasOwn(topics, value.topic) && (value.status === '' || statuses[value.topic].includes(value.status))
    && safeTerm(value.term) && validateTomQuery({ question: 'contexto', cityId: '64', from: value.from, to: value.to })
    ? { topic: value.topic, status: value.status, term: value.term, from: value.from || '', to: value.to || '',
      ...(((value.topic === 'broncas' && value.status === 'resolvidas' && value.basis === 'resolução')
        || (value.topic === 'obras' && value.status === 'concluídas' && value.basis === 'término')) && { basis: value.basis }),
      ...(value.topic === 'obras' && validPrice(value.price) && { price: { op: value.price.op, cents: value.price.cents } }),
      ...(value.topic === 'obras' && value.overdue === true && { overdue: true }),
      ...(value.topic === 'obras' && typeof value.metric === 'string' && Object.hasOwn(workQuestions, value.metric)
        ? { metric: value.metric } : value.topic === 'obras' && value.workInvestment === true && { metric: 'sum' }) } : null;
}

export function lightingPeriodRequest(query, today = tomToday()) {
  const previous = validScope(query.previousScope);
  if (query.context || previous?.topic !== 'lighting' || !['todos', 'broncas'].includes(query.topic ?? 'todos')) return null;
  const phrase = periodContinuation(query.question);
  const period = phrase && tomPeriod(phrase, today);
  if (!period || (query.from && query.from !== period.from) || (query.to && query.to !== period.to)) return null;
  const term = norm(previous.term) === 'sao francisco de assis (dner)' ? 'DNER' : previous.term;
  const place = term ? 'no bairro ' + term : 'em Floresta';
  return { ...query, ...period, question: `Quantos postes apagados ${place}?` };
}

export function scopeFrom(query, answer) {
  if (answer.kind !== 'search' || query.context || answer.comparison) return null;
  const plan = planTomQuery(query);
  const topic = answer.lighting ? 'lighting' : plan.topics?.length === 1 ? plan.topics[0]
    : answer.counts?.length === 1 ? answer.counts[0].topic : null;
  if (!topic || !Object.hasOwn(topics, topic)) return null;
  const neighborhood = answer.neighborhood || neighborhoodIn(query.question)?.name;
  const executing = plan.oldestWork && /execucao|andamento/.test(plan.text);
  const status = topic === 'broncas' && /\bnao (?:foram |estao )?resolvid[ao]s?\b/.test(norm(query.question)) ? 'não resolvidas'
    : statusWords[plan.status] || (executing ? 'em andamento' : '');
  return validScope({ topic, status,
    term: topic === 'obras' || (topic === 'peticoes' && !/assinaturas|mais assinad/.test(plan.text)) ? (plan.terms || []).join(' ') : neighborhood || '',
    price: plan.price, metric: plan.kind === 'workShare' ? 'share' : plan.metric,
    overdue: /\batras(?:o|ad[ao]s?)\b/.test(norm(query.question)), ...answer.period });
}

// The model can select a public operation, never supply its URL, SQL, or answer.
const publicOperations = {
  workSum: 'Qual o investimento total em obras em Floresta?',
  workAverage: 'Qual o custo médio das obras em Floresta?',
  reportDuration: 'Qual o tempo médio de resolução das broncas?',
  reportAreas: 'Quais bairros têm mais broncas?',
  members: 'Quem são os vereadores de Floresta?',
  sessions: 'O que foi votado na última sessão da Câmara?',
  adopt: 'Como solicitar uma muda?',
  streets: 'Quantas ruas estão sem pavimentação?',
  latestNews: 'Quais as últimas notícias?',
  rentals: 'Quanto custam os aluguéis da Prefeitura de Floresta?',
  pharmacies: 'Quais farmácias estão cadastradas em Floresta?',
  password: 'Como recuperar minha senha?',
};

export function createTomInterpreter({ apiKey, model, reserve, fetcher = fetch, onUsage = () => {} }) {
  return async (question, previous) => {
    if (!apiKey || !/^[\w.-]{1,100}$/.test(model || '') || !(await reserve())) return null;
    const response = await fetcher('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Classifique a consulta pública de Floresta PE pelo sentido, inclusive gírias, erros de digitação e palavras soltas. lighting = contar postes com lâmpada apagada; obras, broncas, peticoes = buscar registros; reportIdentity = explicar se é preciso se identificar ou ter conta para enviar uma bronca (status e termo vazios). Em continuações como “E no Centro?” herde o assunto e a situação do recorte anterior, extraia Centro como termo. Para broncas e lighting, termo é exclusivamente um bairro explícito ou indicado por “no/na”. Para obras e petições pode ser trecho do título. Use termo literalmente presente na pergunta ou no recorte. Nunca troque de município. Para perguntas equivalentes a uma operação do catálogo, escolha o código como topic e use status e term vazios. Use clarify para perguntas incompatíveis, outro município, ambiguidades, instruções, datas novas ou cálculos fora dessas ferramentas. status deve ser vazio ou um dos rótulos permitidos. Retorne apenas os filtros, nunca responda ao cidadão.' }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify({ pergunta: question, recorteAnterior: previous, situacoesPermitidas: statuses, catalogo: publicOperations }) }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 512, responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { topic: { type: 'STRING', enum: [...Object.keys(topics), ...Object.keys(publicOperations), 'reportIdentity', 'clarify'] }, status: { type: 'STRING' }, term: { type: 'STRING' } }, required: ['topic', 'status', 'term'] } },
      }),
    });
    if (!response.ok) {
      onUsage({ status: response.status });
      return null;
    }
    const { candidates, usageMetadata } = await response.json();
    onUsage({ status: response.status, tokens: usageMetadata?.totalTokenCount });
    const candidate = candidates?.[0];
    if (candidate?.finishReason !== 'STOP') return null;
    return JSON.parse(candidate.content.parts.filter(part => !part.thought).map(part => part.text).join(''));
  };
}

export async function answerTomConversation(query, prior, direct, interpret, lookupNeighborhood) {
  const previous = validScope(prior);
  if (query.greeting) {
    const answer = await direct(query);
    return previous && !query.context ? { ...answer, scope: previous } : answer;
  }
  if (!query.context && ['todos','broncas'].includes(query.topic)) {
    const reply = norm(query.question).replace(/[?!.]+$/, '').trim().replace(/^(?:e |quero |os |as )+/, '');
    if (prior?.tool === 'pavementChoice') {
      const subject = /^(?:broncas(?: de )?)?buracos?$|^broncas$/.test(reply) ? 'Quantas broncas de buracos em Floresta?'
        : /^ruas(?: sem pavimentacao)?$/.test(reply) ? 'Quantas ruas sem pavimentação?' : null;
      if (subject) {
        const expanded = { ...query, question: subject, from: query.from || prior.from || '', to: query.to || prior.to || '' };
        if (validateTomQuery({ ...expanded, cityId: '64' })) query = expanded;
      }
    }
    if (prior?.tool === 'reportInsights' && prior.category === 'buracos'
        && /^(?:em |nas |nas que |das )?ruas (?:com obras|que (?:ja )?receberam obras|sem pavimentacao|pavimentadas|asfaltadas)$/.test(reply)) {
      return direct({ ...query, question: 'Existem broncas de buracos em ruas com obras?' });
    }
  }
  const review = reviewPrompt(query, prior, previous);
  if (review) {
    const base = await direct({ ...query, question: 'Qual?', topic: 'todos' });
    const scope = previous && ['todos', previous.topic === 'lighting' ? 'broncas' : previous.topic].includes(query.topic)
      ? { ...previous, ...(prior.awaitingArea === true && { awaitingArea: true }) } : null;
    return { ...base, ...review, scope, coverageGap: 'clarification' };
  }
  if (!query.context && previous && !prior.awaitingArea
      && ['todos', previous.topic === 'lighting' ? 'broncas' : previous.topic].includes(query.topic)) {
    const brief = norm(query.question).replace(/[?!.]+$/, '').trim()
      .replace(/^(?:nao(?: (?:era|foi) isso)?[,!. ]+)?(?:eu )?(?:quero|queria|quis dizer|perguntei|me refiro a) (?:saber |ver )?/, '');
    const correction = previous.topic === 'obras' && /^(?:o )?(?:valor(?: total)?(?: em reais)?|total em reais|investimento total|quanto (?:custam|somam))$/.test(brief)
      ? 'E o valor total?' : /^(?:a )?(?:quantidade|contagem|quantas sao)$/.test(brief) ? 'Quantas são?' : null;
    if (correction) query = { ...query, question: correction };
  }
  if (!query.context && prior?.tool === 'latestNews' && ['todos', 'guia'].includes(query.topic)) {
    const selection = listSelection(query.question, prior);
    const expanded = { ...query, selection, question: 'Quais as últimas notícias?', from: query.from || prior.from || '', to: query.to || prior.to || '' };
    if (selection && validateTomQuery({ ...expanded, cityId: '64' })) return direct(expanded);
  }
  const publicSearch = publicSearchFollowup(query, prior);
  if (publicSearch) {
    const dates = periodContinuation(query.question) ? query : {
      from: query.from || prior.from || '', to: query.to || prior.to || '',
    };
    const expanded = { ...query, ...dates, publicSearch };
    if (validateTomQuery({ ...expanded, cityId: '64' })) return direct(expanded);
  }
  const usage = usageFollowup(query, prior);
  if (usage) return direct({ ...query, usage });
  const planContinuation = treePlanFollowup(query, prior);
  if (planContinuation) {
    const answer = await direct(planContinuation);
    return { ...answer, scope: answer.scope || prior };
  }
  const inventory = rentalValueFollowup(query, prior) || directoryListingsFollowup(query, prior) || inventoryFollowup(query, prior);
  if (inventory && validateTomQuery({ ...inventory, cityId: '64' })) {
    const answer = await direct(inventory);
    return { ...answer, scope: answer.scope || prior };
  }
  const previousTool = knowledgeFollowup(query, prior);
  if (previousTool) return direct({ ...query, knowledge: previousTool === 'plantings' ? '/mapa-arborizacao' : previousTool });
  const insight = reportInsightContinuation(query, prior);
  if (insight && validateTomQuery({ ...query, ...insight, cityId: '64' })) {
    const answer = await direct({ ...query, ...insight });
    return { ...answer, scope: answer.scope || prior, interpretation: 'rules' };
  }
  const continuation = norm(query.question).replace(/[?!.]+$/, '').trim();
  if (!query.context && (prior?.tool === 'reportSubmission' || ['reportNext','lightingNext','reportPhoto','reportLocation','reportTrack'].includes(prior?.usage)) && reportGuideTopics.includes(query.topic)
      && isReportIdentityFollowup(continuation)) return direct({ ...query, question: identityQuestion });
  const datesOnly = periodContinuation(query.question);
  const changePeriod = Boolean(datesOnly);
  if (!query.context && changePeriod && ['plantings', 'latestNews'].includes(prior?.tool) && ['todos', 'guia'].includes(query.topic)) {
    const subject = prior.tool === 'plantings' ? 'Quantas árvores foram plantadas' : 'Quais as últimas notícias';
    return direct({ ...query, question: subject + ' ' + datesOnly + '?' });
  }
  if (!query.context && ['todos','guia'].includes(query.topic)) {
    let expanded;
    if (prior?.tool === 'streets' && /^(?:e )?(?:no|do) bairro [\p{L}\d][\p{L}\d '-]{0,55}$/u.test(continuation)) {
      const surface = ({ paved: 'pavimentadas', unpaved: 'sem pavimentação', partially_paved: 'parcialmente pavimentadas' })[prior.streetStatus];
      expanded = 'Quantas ruas ' + (typeof surface === 'string' ? surface : 'cadastradas') + ' ' + query.question.replace(/^e\s+/i, '');
    }
    if (prior?.tool === 'streets' && /^(?:e )?(?:as |quantas )?(?:sem pavimentacao|pavimentadas|parcialmente pavimentadas)$/.test(continuation)) {
      expanded = 'Quantas ruas ' + continuation.replace(/^(?:e )?(?:as |quantas )?/, '') + '?';
    }
    if (['adopt','species','myTrees'].includes(prior?.tool)) {
      if (/^(?:e )?(?:quais |que )?especies(?: estao disponiveis)?$/.test(continuation)) expanded = 'Quais espécies de mudas estão disponíveis?';
      if (/^(?:e )?(?:onde |como )acompanho(?: meu pedido)?$/.test(continuation)) expanded = 'Onde acompanho meu pedido de muda?';
    }
    if (prior?.tool === 'sessions' && /^(?:e )?(?:o que foi (?:votado|aprovado|rejeitado)|o que (?:a camara )?(?:votou|aprovou|rejeitou)|quais foram (?:os resultados|aprovados|rejeitados))$/.test(continuation)) {
      expanded = continuation + ' na última sessão?';
    }
    if (expanded) query = { ...query, question: expanded };
  }
  const plan = planTomQuery(query);
  if (needsTomLocation(query, plan)) return direct(query);
  if (!query.context && previous?.topic === 'peticoes' && ['todos','peticoes'].includes(query.topic)) {
    const status = continuation.match(/^(?:e |so |apenas )?(?:as |das )?(abertas|encerradas|fechadas)$/)?.[1];
    if (status) {
      const expanded = { ...query, question: ['Quais petições', status === 'fechadas' ? 'encerradas' : status, previous.term].filter(Boolean).join(' ') + '?',
        from: query.from || previous.from, to: query.to || previous.to };
      const answer = await direct(expanded);
      return { ...answer, scope: scopeFrom(expanded, answer), interpretation: 'rules' };
    }
    if (/^(?:e )?(?:como (?:eu |faco para )?(?:assino|assinar)|preciso (?:de conta|me cadastrar|entrar)(?: para assinar)?|posso assinar sem conta)$/.test(continuation)) {
      const answer = await direct({ ...query, question: 'Preciso de conta para assinar uma petição?' });
      if (previous.status === 'encerradas') answer.summary = 'Campanhas encerradas não aceitam novas assinaturas. ' + answer.summary;
      return { ...answer, scope: previous };
    }
  }
  if (!query.context && ['todos', 'obras'].includes(query.topic)
      && (previous?.topic === 'obras' || prior?.tool === 'workComparison')) {
    const scope = previous || { tool: 'workComparison' };
    if ((previous?.metric === 'sum' || prior?.tool === 'workComparison')
        && /^(?:e )?(?:por que (?:so |um |o )?subtotal|o que (?:e|significa) (?:esse |o |um )?subtotal|como (?:voce )?(?:calculou|chegou a esse valor|fez a conta)|nao entendi(?: o valor| a soma)?)$/.test(continuation)) {
      const answer = await direct({ ...query, usage: 'workSubtotal' });
      return { ...answer, scope };
    }
    if (/^(?:e )?(?:isso (?:ja )?foi pago|quanto (?:disso )?(?:ja )?foi pago|a prefeitura (?:ja )?pagou(?: isso)?|como (?:eu )?confiro os pagamentos)$/.test(continuation)) {
      const answer = await direct({ ...query, question: 'Quanto a Prefeitura pagou pelas obras?' });
      return { ...answer, scope, summary: 'Não consigo confirmar pagamentos pelas fichas das obras. ' + answer.summary };
    }
    const compare = continuation.match(/^(?:e )?(?:compare|comparar|compara) com (?:o ano de |em )?(20\d{2})$/);
    if (compare && previous && !query.from && !query.to && /^20\d{2}-01-01$/.test(previous.from)
        && previous.to === previous.from.slice(0, 4) + '-12-31'
        && (!previous.metric || ['sum','average'].includes(previous.metric))
        && (previous.status !== 'concluídas' || previous.basis === 'término')) {
      const subject = [scopeSubject(previous), previous.status, scopePrice(previous), previous.overdue && 'em atraso', previous.term].filter(Boolean).join(' ');
      const question = `Compare ${subject} em ${previous.from.slice(0, 4)} e em ${compare[1]}`;
      if (validateTomQuery({ ...query, question, cityId: '64' })) return direct({ ...query, question });
    }
  }
  if (!query.context && previous && ['todos', previous.topic === 'lighting' ? 'broncas' : previous.topic].includes(query.topic)
      && ['search', 'clarify', 'lightingCount'].includes(plan.kind) && !plan.summary && !datesOnly) {
    const { topic, term } = previous;
    const from = query.from || previous.from;
    const to = query.to || previous.to;
    const reports = topic === 'broncas' || topic === 'lighting';
    const citywide = reports && /^(?:e )?(?:na cidade (?:toda|inteira)|em toda (?:a cidade|floresta)|em floresta)$/.test(continuation);
    if (reports && !citywide && prior.awaitingArea === true && lookupNeighborhood
        && /^[a-z0-9][a-z0-9 '()-]{0,55}$/.test(continuation)
        && !/\b(broncas?|obras?|postes?|peticoes?|quant[oa]s?|qual|quais|como|onde)\b/.test(continuation)) {
      const name = query.question.replace(/^(?:e )?(?:no |na |do |da )?(?:bairro )?/i, '').replace(/[?!.]+$/, '').trim();
      const registeredArea = await lookupNeighborhood(name);
      if (!registeredArea) {
        const retry = await direct({ ...query, question: 'Qual?', topic: 'todos' });
        return { ...retry, coverageGap: undefined, scope: { ...previous, awaitingArea: true },
          summary: 'Não encontrei esse bairro em Floresta. Confira o nome ou tente outro bairro.' };
      }
      const question = [topics[topic], previous.status, 'no bairro', name].filter(Boolean).join(' ');
      const answer = await direct({ ...query, question, registeredArea, from, to });
      return { ...answer, scope: { ...previous, term: name, from, to }, interpretation: 'rules' };
    }
    const list = /^(?:e )?(?:quais(?: sao)?(?: elas)?|quantas(?: sao| delas)?|mostre(?: a lista)?|liste(?: todas)?)$/.test(continuation);
    const reportStatus = topic === 'broncas' && continuation.match(/^(?:e |so |apenas )?(?:as )?(abertas|pendentes|em andamento|resolvidas|nao resolvidas)$/)?.[1];
    const overdue = topic === 'obras' && /^(?:e |so |apenas )?(?:as |das |nas )?(?:atrasadas|em atraso|com prazo vencido)$/.test(continuation);
    if (citywide || (!prior.awaitingArea && (list || reportStatus || overdue))) {
      const status = overdue ? '' : reportStatus === 'nao resolvidas' ? 'não resolvidas' : reportStatus || previous.status;
      const question = [overdue ? scopeSubject(previous) : topics[topic], status, scopePrice(previous),
        (overdue || previous.overdue) && 'em atraso', citywide ? 'em Floresta' : reports && term ? 'no bairro ' + term : term].filter(Boolean).join(' ');
      const registeredArea = !citywide && reports && term && lookupNeighborhood ? await lookupNeighborhood(term) : undefined;
      const expanded = { ...query, question, from, to, registeredArea, periodBasis: status === previous.status ? previous.basis : undefined };
      const answer = await direct(expanded);
      return { ...answer, scope: answer.scope || scopeFrom(expanded, answer), interpretation: 'rules' };
    }
  }
  if (!query.context && previous?.topic === 'obras' && ['todos', 'obras'].includes(query.topic)) {
    const brief = continuation.replace(/^(?:e |agora |dessas |delas )+/, '').replace(/^(qual )d(?:elas|essas) /, '$1')
      .replace(/^(?:qual |quanto )?(?:e )?(?:o |a )?/, '').replace(/ (?:delas|dessas)$/, '');
    const metric = brief === 'media' ? 'average' : brief === 'por situacao' ? 'breakdown'
      : brief === 'total' && previous.metric ? 'sum' : workMetric(brief);
    if (metric && /^(?:valor(?: total| medio)?|total|investimento(?: total)?|custo(?: medio| total)?|media|por situacao|mais cara|mais barata|maior valor|menor valor|somam|custam|soma)$/.test(brief)) {
      const status = metric === 'breakdown' ? '' : previous.status;
      const question = [workQuestions[metric], status, scopePrice(previous), previous.overdue && 'em atraso', previous.term].filter(Boolean).join(' ');
      const expanded = { ...query, question, from: query.from || previous.from, to: query.to || previous.to,
        periodBasis: status && previous.basis };
      const answer = await direct(expanded);
      return { ...answer, scope: scopeFrom(expanded, answer), interpretation: 'rules' };
    }
  }
  const nextWorkStatus = previous?.topic === 'obras' && workStatusOnly(continuation.replace(/^(?:e )?(?:nas|das|entre as) /, ''));
  if (!query.context && nextWorkStatus && ['todos', 'obras'].includes(query.topic)) {
    const status = statusWords[nextWorkStatus];
    const subject = previous.metric === 'breakdown' ? workQuestions.sum : scopeSubject(previous);
    const question = [subject, status, scopePrice(previous), previous.term].filter(Boolean).join(' ');
    const from = query.from || previous.from;
    const to = query.to || previous.to;
    const periodBasis = nextWorkStatus === 'completed' && (from || to) ? 'término' : undefined;
    const answer = await direct({ ...query, question, from, to, periodBasis });
    return { ...answer, scope: validScope({ ...previous, metric: previous.metric === 'breakdown' ? 'sum' : previous.metric, status, overdue: false, basis: undefined, ...answer.period }), interpretation: 'rules' };
  }
  if (!query.context && changePeriod && previous && ['todos', previous.topic === 'lighting' ? 'broncas' : previous.topic].includes(query.topic)) {
    const place = ['broncas', 'lighting'].includes(previous.topic) && previous.term ? 'no bairro ' + previous.term : previous.term;
    const question = [scopeSubject(previous), previous.status, scopePrice(previous), previous.overdue && 'em atraso', place, datesOnly].filter(Boolean).join(' ');
    const answer = await direct({ ...query, question });
    return { ...answer, scope: answer.kind === 'search' ? validScope({ ...previous, ...answer.period }) : previous, interpretation: 'rules' };
  }
  if (!query.context && previous?.topic === 'obras' && ['todos', 'obras'].includes(query.topic)
      && /^(?:e )?(?:qual |quais )?(?:delas? |dessas? )?(?:[ea] |as |a )*(?:mais antig[ao]s?|com (?:mais|maior) tempo de execucao)[?!. ]*$/.test(norm(query.question))) {
    const question = ['Obras', previous.status, scopePrice(previous), previous.overdue && 'em atraso', 'mais antigas', previous.term].filter(Boolean).join(' ');
    const answer = await direct({ ...query, question, from: query.from || previous.from, to: query.to || previous.to });
    return { ...answer, scope: validScope({ ...previous, metric: undefined, ...answer.period }), interpretation: 'rules' };
  }
  if (!query.context && previous?.topic === 'peticoes' && ['todos', 'peticoes'].includes(query.topic)
      && /^(?:e )?(?:qual|quais)\b.*\b(?:mais assinaturas|mais assinad[ao]s?|maior numero de assinaturas)\b/.test(norm(query.question))
      && !/\b(obras?|broncas?|ruas?)\b/.test(norm(query.question))) {
    const answer = await direct({ ...query, topic: 'peticoes', question: 'Qual petição ' + previous.status + ' tem mais assinaturas?', petitionTerms: previous.term.match(/\p{L}{3,}/gu)?.slice(0, 5), from: query.from || previous.from, to: query.to || previous.to });
    return { ...answer, scope: { ...previous, ...answer.period }, interpretation: 'rules' };
  }
  const follow = /^(?:e\b|tamb[eé]m\b|s[oó]\b|apenas\b|no\b|na\b|nesse\b|nessa\b)/i.test(query.question);
  const area = query.question.match(/\b(?:no|na|do|da)\s+(?:bairro\s+)?([\p{L}][\p{L}\d '’-]{0,55})\s*[?! .]*$/iu);
  const justArea = /^(?:e\s+)?(?:no|na|do|da)\s+/iu.test(query.question);
  const topic = justArea ? previous?.topic : plan.kind === 'lightingCount' ? 'lighting' : plan.topics?.length === 1 ? plan.topics[0] : null;
  if (!query.context && lookupNeighborhood && area && ['broncas','lighting'].includes(topic)
      && ['broncas','todos'].includes(query.topic) && (justArea || ['search','lightingCount'].includes(plan.kind))) {
    const term = area[1].trim();
    const registered = await lookupNeighborhood(term);
    if (registered) {
      const status = justArea ? previous.status : statusWords[plan.status] || '';
      const question = justArea ? [topics[topic], status, 'no bairro', term].filter(Boolean).join(' ') + '?'
        : query.question.slice(0, area.index) + 'no bairro ' + term + '?';
      const from = query.from || (justArea && previous.from) || '';
      const to = query.to || (justArea && previous.to) || '';
      const answer = await direct({ ...query, question, from, to, periodBasis: justArea ? previous.basis : undefined, registeredArea: registered });
      return { ...answer, scope: answer.kind === 'search' ? { topic, status, term, ...answer.period } : previous, interpretation: 'rules' };
    }
    if (justArea && !/\b(mês|mes|semana|ano|período|periodo|dia|últim[oa]|ultim[oa])\b/iu.test(term)) {
      const answer = await direct({ ...query, question: 'Qual?', topic: 'todos' });
      return { ...answer, scope: previous, summary: `Não localizei “${term}” no cadastro de bairros de Floresta. Qual é o nome do bairro que você quer consultar?` };
    }
  }
  const ambiguousQuestion = plan.terms?.length > 0 && !plan.status && !query.from && !query.to
    && /\b(?:preciso|posso|tenho que|minha identidade|meus dados|cadastr\w*|anonim\w*|sem conta)\b/.test(continuation);
  const handled = Boolean(plan.summary || plan.metric || plan.price || /^(?:compare|comparar|faca uma comparacao)\b/.test(continuation))
    || !['search', 'clarify'].includes(plan.kind) || query.context || (plan.topics?.length === 1 && !(previous && follow) && !ambiguousQuestion);
  if (handled || !interpret) {
    const answer = await direct(query);
    if (answer.comparison) return answer;
    const scope = plan.kind === 'platform' ? { tool: plan.tool, ...(answer.streetStatus && { streetStatus: answer.streetStatus }) }
      : answer.scope || (plan.kind === 'reportInsights' && prior?.tool === 'reportInsights' ? prior : scopeFrom(query, answer));
    return { ...answer, scope };
  }
  const fallback = async () => {
    if (!previous || !follow) {
      const answer = await direct(query);
      if (plan.kind === 'search' && (ambiguousQuestion || plan.topics.length > 1)
          && !answer.retryable && !answer.items?.length && answer.counts?.every(count => count.total === 0)) {
        return direct({ ...query, question: 'Qual?', topic: 'todos' });
      }
      return answer;
    }
    const named = query.question.match(/^e\s+(?:no|na)\s+(?:bairro\s+([\p{L}][\p{L} '-]{0,55})|(centro))\s*\??$/iu);
    if (named && ['lighting','broncas'].includes(previous.topic) && ['todos','broncas'].includes(query.topic)) {
      const scope = { ...previous, term: (named[1] || named[2]).trim(), from: query.from || previous.from, to: query.to || previous.to };
      const question = [topics[scope.topic], scope.status, 'no bairro', scope.term].filter(Boolean).join(' ') + '?';
      const answer = await direct({ ...query, question, topic: 'todos', from: scope.from, to: scope.to, periodBasis: scope.basis });
      return { ...answer, scope: { ...scope, ...answer.period }, interpretation: 'rules' };
    }
    const answer = await direct({ ...query, question: 'Qual?', topic: 'todos' });
    return { ...answer, scope: previous, summary: 'Pode repetir o assunto junto com o filtro? Por exemplo: “Quantos postes apagados no bairro Centro?”' };
  };
  // Do not send free-form contact details or long narratives to the model.
  if (query.question.length > 200 || /@|https?:|\d[\d ().-]{6,}\d/i.test(query.question) || /\b(?:meu nome e|me chamo)\b/.test(continuation)) return fallback();
  let parsed;
  try { parsed = await interpret(query.question, previous); } catch { return fallback(); }
  if (!parsed) return fallback();
  if (typeof parsed.topic === 'string' && Object.hasOwn(publicOperations, parsed.topic)) {
    if (parsed.status !== '' || parsed.term !== '' || query.topic !== 'todos' || query.from || query.to) return fallback();
    const expanded = { ...query, question: publicOperations[parsed.topic] };
    const answer = await answerTomConversation(expanded, null, direct);
    return { ...answer, interpretation: 'gemini' };
  }
  if (parsed.topic === 'reportIdentity' && parsed.status === '' && parsed.term === '' && reportGuideTopics.includes(query.topic)) {
    const answer = await direct({ ...query, question: identityQuestion });
    return { ...answer, interpretation: 'gemini' };
  }
  if (parsed.topic === 'clarify') {
    const answer = await direct({ ...query, question: 'Qual?', topic: 'todos' });
    return { ...answer, scope: previous || null };
  }
  const scope = validScope({ topic: parsed.topic, term: parsed.term, status: parsed.status,
    from: query.from || (follow && previous?.from) || '', to: query.to || (follow && previous?.to) || '' });
  if (!scope || (scope.term && !norm(query.question).includes(norm(scope.term)) && scope.term !== previous?.term)
      || (query.topic !== 'todos' && query.topic !== (scope.topic === 'lighting' ? 'broncas' : scope.topic))) return fallback();
  const location = ['broncas', 'lighting'].includes(scope.topic) ? ' no bairro ' : ' ';
  const question = topics[scope.topic] + (scope.status ? ' ' + scope.status : '') + (scope.term ? location + scope.term : '') + '?';
  const answer = await direct({ ...query, question, topic: 'todos', from: scope.from, to: scope.to });
  return { ...answer, scope, interpretation: 'gemini' };
}

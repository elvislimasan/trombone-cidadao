import { compareTomPeriods } from './tomComparison.js';
import { publicSearchAnswer, publicSearchPlan } from './tomPublicSearch.js';
import { workMetric, workKeywords, invalidWorkScope, workValues, workPrice, validPrice, priceLabel } from './tomWorkMetrics.js';
import { answerPlatform, platformTool } from './tomPlatform.js';
import { inventoryAnswer, inventoryTool } from './tomInventories.js';
import { answerTreePlan, wantsTreePlan } from './tomTreePlan.js';
import { interpretTomSpelling } from './tomSpelling.js';
import { knowledgeAnswer, knowledgeTool, topicGuide } from './tomKnowledge.js';
import { periodContinuation, periodPhrases, tomPeriod, tomToday } from './tomPeriods.js';
import { registeredNeighborhood } from './reportNeighborhoods.js';
import { isTomCapabilitiesQuestion, planReportInsight, reportInsightCategories, reportInsightStatus } from './tomReportInsights.js';
import { publicTitle, reportParticipationIntent, reportSubject, wantsLightingCount, workStatusIn, workStatusOnly } from './tomLanguage.js';
import { rentalValueAnswer, rentalValueIntent } from './tomRentalValues.js';
import { usageAnswer, usageIntent } from './tomUsage.js';
import { directoryListingsAnswer, directoryListingsIntent } from './tomDirectoryListings.js';

export const TOM_CITY = { id: '64', name: 'Floresta', uf: 'PE' };
export const TOM_DEV_HOST = 'xxdletrjyjajtrmhwzev.supabase.co';
const TOM_PROD_HOST = 'mrejgpcxaevooofyenzq.supabase.co';

export function tomOriginAllowed(supabaseUrl, origin) {
  const base = supabaseUrl?.replace(/\/$/, '');
  const isDevelopment = base === 'https://' + TOM_DEV_HOST;
  const isProduction = base === 'https://' + TOM_PROD_HOST;
  if (!isDevelopment && !isProduction) return false;
  if (!origin || origin === 'https://localhost' || origin === 'capacitor://localhost') return true;
  if (isProduction) {
    return origin === 'https://trombonecidadao.com.br' || origin === 'https://www.trombonecidadao.com.br';
  }
  return origin === 'https://trombone-cidadao.vercel.app'
    || /^https:\/\/trombone-cidadao-(?:[a-z0-9]{9}|git-main-create-avatar)-elvis-limas-projects\.vercel\.app$/.test(origin)
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
export const TOM_MAX_QUESTION = 400;
export const TOM_TOPICS = ['todos', 'obras', 'broncas', 'peticoes', 'guia'];
const SOURCE_LIMIT = 5;
const RESULT_PAGE_SIZE = 20;
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const asDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const normalize = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const spending = /\b(gastos?|gasta|gastou|pagamentos?|pagou|pag[oa]s?|despesas?|desembolsos?|desembolsa|empenhos?|licitacoes|contratos?)\b/;
const eventDates = { resolução: 'resolved_at', término: 'end_date' };

const sources = {
  obras: {
    table: 'public_works', label: 'Obra', path: '/obras-publicas', date: 'created_at',
    fields: 'id,title,created_at,last_update,status,start_date,end_date,expected_end_date,total_value,execution_percentage',
    filters: { city_id: `eq.${TOM_CITY.id}`, is_complete: 'eq.true' },
    search: ['title', 'description'],
    status: { planned: 'Prevista', tendered: 'Licitada', 'in-progress': 'Em andamento', stalled: 'Paralisada', unfinished: 'Inacabada', completed: 'Concluída' },
  },
  broncas: {
    table: 'reports', label: 'Bronca', path: '/bronca', date: 'created_at',
    fields: 'id,title,created_at,resolved_at,status,category:categories(name)',
    filters: { city_id: `eq.${TOM_CITY.id}`, is_public: 'eq.true', moderation_status: 'eq.approved', status: 'neq.duplicate' },
    search: ['title', 'neighborhood'],
    status: { pending: 'Pendente', 'in-progress': 'Em andamento', pending_resolution: 'Aguardando confirmação', resolved: 'Resolvida' },
  },
  peticoes: {
    table: 'petitions', label: 'Abaixo-assinado', path: '/abaixo-assinado', date: 'created_at',
    fields: 'id,title,created_at,updated_at,status,report:reports!inner(city_id)',
    filters: { 'report.city_id': `eq.${TOM_CITY.id}`, 'report.is_public': 'eq.true', 'report.moderation_status': 'eq.approved', status: 'in.(open,closed,victory)' },
    search: ['title'],
    status: { open: 'Aberto', closed: 'Encerrado', victory: 'Vitória registrada' },
  },
};

const ignored = new Set('qual quais quero gostaria saber veja sobre status situacao como esta estao tem existe existem encontre pesquisar busque mostre lista listar todas todos algum alguma algum muitas muitos quanto quantas quantos que quem onde posso pode poderia quando foram foi ser sao pelo pela pelas pelos com sem uma umas uns dos das para por nos nas na no em da do de ao aos os as um eu meu minha meus minhas esse essa isso aqui ali la cidade municipio floresta mais recente recentes ultimo ultimos ultima ultimas dias mes meses ano anos obra obras bronca broncas denuncia denuncias peticao peticoes abaixo assinado assinados publicada publicadas publicos publicas obra obras registrado registrada registrados registradas problema problemas periodo cadastrada cadastradas prazo valor valores custo cronograma atraso atrasada atrasadas atrasado andamento andamento concluida concluidas resolvida resolvidas pendente pendentes paralisada paralisadas prevista previstas inacabada inacabadas licitada licitadas aberta abertas aberto abertos encerrada encerradas foi voce voces trombone cidadao'.split(' '));
for (const word of 'oi ola bom boa dia tarde noite favor ai pra mim diz diga fala fale conta conte ver mostrar verifique consultar verifica checar busca queria atualmente agora ainda total quantidade numero numeros reclamacao reclamacoes ocorrencia ocorrencias chamado chamados relato relatos reformas reforma construcoes construcao houve ficaram continuam seguem mantem estariam tava tavam tao'.split(' ')) ignored.add(word);
const has = (text, expression) => expression.test(text);
const defaultAction = { label: 'Abrir mapa de broncas', to: '/mapa' };
const newReportAction = { label: 'Revisar no formulário de bronca', to: '/mapa?criar_bronca=1' };

// Consume only complete greetings. Keep the original spelling of any question that follows.
const greetingPrefix = /^(?:tom[\s,!]+)?(oi+e*|oi+ê+|ol[áa]+|opa|e a[ií]|bom dia|boa tarde|boa noite|saudações|saudacoes|tudo bem|tudo bom|como vai|👋)(?=$|[\s,.!?:👋])(?:[\s,.!?:👋]+tom(?=$|[\s,.!?:👋]))?[\s,.!?:👋]*/iu;

function readGreeting(question) {
  let rest = question.normalize('NFC').replace(/👋\p{Emoji_Modifier}/gu, '👋');
  let greeting = '';
  let match;
  while ((match = rest.match(greetingPrefix))) {
    const phrase = normalize(match[1]);
    if (/^(bom dia|boa tarde|boa noite)$/.test(phrase)) {
      greeting = phrase[0].toUpperCase() + phrase.slice(1);
    } else if (!greeting) {
      greeting = phrase.startsWith('ola') ? 'Olá' : 'Oi';
    }
    rest = rest.slice(match[0].length);
  }
  return { question: rest || question, greeting: rest ? '' : greeting };
}

export function validateTomQuery(body) {
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  const topic = body?.topic ?? 'todos';
  const from = body?.from ?? '';
  const to = body?.to ?? '';
  const context = body?.context ?? null;
  if (!question || question.length > TOM_MAX_QUESTION || body.cityId !== TOM_CITY.id
      || !TOM_TOPICS.includes(topic) || (from !== '' && !asDate(from)) || (to !== '' && !asDate(to))
      || (from && to && from > to)
      || (context && (!Object.hasOwn(sources, context.topic) || typeof context.id !== 'string' || !UUID.test(context.id)))) {
    return null;
  }
  const message = readGreeting(question);
  return { question: interpretTomSpelling(message.question), ...(message.greeting && { greeting: message.greeting }),
    topic, from, to, context: context ? { topic: context.topic, id: context.id } : null };
}

export function validateTomResultPage({ resultSet, page } = {}) {
  if (!resultSet || !Number.isSafeInteger(page) || page < 1 || page > 10_000) return null;
  const { topic, price, from = '', to = '', basis, status, neighborhood, terms = [], order, overdue, openReports, reportCategory, issueType, asOf, includeAwaiting } = resultSet;
  if (typeof topic !== 'string' || !Object.hasOwn(sources, topic) || (from !== '' && !asDate(from)) || (to !== '' && !asDate(to)) || (from && to && from > to)
      || (status && (typeof status !== 'string' || !Object.hasOwn(sources[topic].status, status)))
      || !Array.isArray(terms) || terms.length > 5 || terms.some(term => typeof term !== 'string' || !/^\p{L}{3,200}$/u.test(term))
      || (neighborhood && (topic !== 'broncas' || typeof neighborhood !== 'string' || !/^[\p{L}\p{M}\d '’()-]{1,80}$/u.test(neighborhood)))
      || (price != null && (topic !== 'obras' || !validPrice(price)))
      || (order && (topic !== 'obras' || !['value', 'lowest', 'start', 'deadline'].includes(order)))
      || (basis && !((topic === 'broncas' && basis === 'resolução') || (topic === 'obras' && basis === 'término')))
      || (overdue && topic !== 'obras') || (openReports && topic !== 'broncas') || (asOf && !asDate(asOf))
      || (reportCategory && (topic !== 'broncas' || !Object.hasOwn(reportInsightCategories, reportCategory)))
      || (includeAwaiting && (topic !== 'broncas' || !openReports || status))
      || (issueType && (topic !== 'broncas' || issueType !== 'lamp_off' || reportCategory !== 'iluminacao'))) return null;
  return { page, resultSet: { topic, price, from, to, basis, status, neighborhood, terms, order, overdue: overdue === true,
    openReports: openReports === true, includeAwaiting: includeAwaiting === true, reportCategory, issueType, asOf } };
}

function resultSetFor(topic, query, terms, status, basis) {
  return {
    topic, from: query.from, to: query.to, basis, terms, status: status || undefined,
    statusLabel: status ? sources[topic].status[status] : query.openReports ? (query.includeAwaiting ? 'Abertas' : 'Pendentes ou em andamento') : undefined,
    ...(topic === 'broncas' && { neighborhood: query.neighborhood, openReports: query.openReports, includeAwaiting: query.includeAwaiting, reportCategory: query.reportCategory, issueType: query.issueType }),
    ...(topic === 'obras' && { price: query.price, overdue: query.overdue, asOf: query.today, order: query.longestOverdue ? 'deadline' : query.oldestWork ? 'start' : query.lowestValue ? 'lowest' : query.highestValue ? 'value' : undefined }),
  };
}

export function neighborhoodIn(question) {
  const clean = question.normalize('NFC');
  const [period] = periodPhrases(normalize(clean));
  const withoutPeriod = period ? clean.slice(0, period.index) + ' ' + clean.slice(period.index + period[0].length) : clean;
  const explicit = withoutPeriod.match(/\bbairro\s+([\p{L}\d][\p{L}\d '’()-]*?)(?=\s+(?:foram|estão|pendentes|resolvidas)\b|[?.!,]|$)/iu);
  const match = explicit || withoutPeriod.match(/\b(?:no|do)\s+(centro|dner)(?=\s*(?:[?.!,]|$)|\s+(?:pendentes|resolvidas)\b)/iu);
  if (!match) return null;
  const name = match[1].trim();
  return { phrase: match[0].trim(), name: ({ centro: 'Centro', dner: 'São Francisco de Assis (DNER)' })[normalize(name)] || name };
}

const recurrenceWords = /\b(?:reincidencias?|reincidentes?|reincidiram)\b/g;
const recurrenceMap = { label: 'Abrir mapa de reincidências', to: '/mapa?reincidencias=1' };

function planReportRecurrences(text) {
  if (!text.match(recurrenceWords)) return null;
  const lighting = /\b(?:iluminacao(?: publica)?|postes?|lampadas?)\b/g;
  const trees = /\b(?:poda(?: de arvores?)?|arvores?|arborizacao)\b/g;
  const categories = [
    text.match(lighting) && 'iluminacao',
    text.match(trees) && 'poda',
  ].filter(Boolean);
  let subject = text;
  for (const [phrase] of periodPhrases(text)) subject = subject.replace(phrase, '');
  const extra = subject.replace(recurrenceWords, '').replace(lighting, '').replace(trees, '')
    .replace(/\b(?:(?:nos? )?ultimos 12 meses|no ultimo ano|floresta(?:[ -]pe)?|cidade inteira)\b/g, '')
    .replace(/\b(?:a|ao|as|o|os|e|que|em|no|na|nos|nas|de|do|da|dos|das|com|sobre|por|favor|me|diga|mostre|quero|saber|qual|quantas?|quantos?|total|quantidade|numero|broncas?|ocorrencias?|relatos?|ha|tem|temos|existem|foram|sao|houve|cadastrad[ao]s?|registrad[ao]s?|identificad[ao]s?|cidade|municipio|portal|mapa)\b/g, '')
    .replace(/[\s.,?!]/g, '');
  return { kind: 'reportRecurrences', category: categories.length === 1 ? categories[0] : null, unsupported: Boolean(extra) };
}

export function needsTomLocation(query, plan) {
  return !query.context && ['search', 'lightingCount', 'workInvestment', 'reportInsights', 'workShare'].includes(plan.kind)
    && /\b(meu bairro|minha rua|perto de mim|aqui perto|minha casa|minha localizacao)\b/.test(normalize(query.question));
}

export function planTomQuery(query) {
  const text = normalize(query.question);
  if (has(text, /\b(socorro|risco imediato|emergencia|incendio em andamento|acidente agora)\b/)) return { kind: 'emergency' };
  if (query.greeting) return { kind: 'capabilities', greeting: query.greeting };
  if (!query.context) {
    const message = text.replace(/[,.!?]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^(?:me ajuda|pode me ajudar|ajuda)(?: tom)?(?: tudo bem)?$/.test(message)) {
      return { kind: 'capabilities' };
    }
    if (/^(?:muito )?(?:obrigad[oa]|valeu)(?: tom)?$/.test(message)) {
      return { kind: 'clarify', summary: 'Por nada! Se quiser, pode continuar a consulta.' };
    }
  }
  if (isTomCapabilitiesQuestion(query)) return { kind: 'capabilities' };
  const guide = !query.context && topicGuide(text);
  if (guide) return { kind: 'capabilities', guide };
  const search = !query.context && (query.publicSearch || publicSearchPlan(query.question, text));
  if (search) return ['todos', 'guia'].includes(query.topic) || (search.potholes && query.topic === 'broncas') ? { kind: 'publicSearch', search } : { kind: 'conflict' };
  const rentalMode = !query.context && rentalValueIntent(text);
  if (rentalMode) return ['todos', 'guia'].includes(query.topic)
    ? { kind: 'inventory', tool: 'rentalValues', mode: rentalMode } : { kind: 'conflict' };
  if (!query.context && /\bquanto (?:a )?prefeitura\b/.test(text)
      && /\b(?:com|em)\s*[….?! ]*$/.test(text)) {
    return { kind: 'clarify', missingSubject: true,
      summary: 'Qual despesa da Prefeitura você quer consultar e de qual período? Posso informar os aluguéis mensais cadastrados ou indicar onde conferir os pagamentos.' };
  }
  if (spending.test(text) || /\b(internacoes?|prontuarios?|dados de pacientes)\b/.test(text)) return { kind: 'unsupported' };
  const usage = query.usage || usageIntent(text);
  if (usage) return { kind: 'guide', usage };
  const participation = !query.context && reportParticipationIntent(text);
  if (participation === 'reportIdentity') return { kind: 'reportIdentity' };
  const pavement = /\b(?:pavimentacao|pavimentad[ao]s?|asfaltad[ao]s?|calcamento|asfalto)\b/.test(text);
  const potholes = /\bburacos?\b/.test(text);
  if (!query.context && participation !== 'report' && (potholes || reportSubject.test(text))
      && (pavement || (/\bobras?\b/.test(text) && /\b(?:ruas?|vias?|perto|proxim[ao]s?|vinculad[ao]s?)\b/.test(text)))
      && !/\b(?:tem|ha|vi|encontrei) (?:um |uma )?buraco\b/.test(text)) {
    const crossing = /\b(?:ruas?|vias?|obras?)\b/.test(text);
    return { kind: 'clarify', pavementChoice: !crossing, summary: crossing
      ? 'Não consigo confirmar quais broncas pertencem a ruas com obras ou a um tipo de pavimentação. Posso consultar a situação de uma rua e os registros próximos. Informe o nome, por exemplo, “Quantos buracos perto da Rua das Flores?”'
      : 'O mapa de broncas tem a categoria “Buracos”. O Mapa de Pavimentação informa a situação das ruas. Você quer contar broncas de buracos ou ruas sem pavimentação?' };
  }
  const recurrences = !query.context && planReportRecurrences(text);
  if (recurrences) {
    return ['todos', 'broncas'].includes(query.topic) ? recurrences : { kind: 'conflict' };
  }
  const insight = query.insight || planReportInsight(query);
  if (insight) {
    return ['todos', 'broncas'].includes(query.topic) ? { kind: 'reportInsights', insight } : { kind: 'conflict' };
  }
  if (!query.context && potholes && /\b(?:quantos|quantas|quantidade|total|numero)\b/.test(text)
      && !/\b(?:obras?|peticoes|legislativ[ao]|projetos?|noticias?)\b/.test(text)) {
    return { kind: 'clarify', summary: 'Consigo contar broncas públicas de buracos em Floresta por bairro, situação ou período. Para consultar a proximidade de uma rua, informe o nome completo dela.' };
  }
  if (participation !== 'report' && wantsLightingCount(text)) return { kind: 'lightingCount' };
  if (!query.context && (query.treePlanMode || wantsTreePlan(text))) return ['todos', 'guia'].includes(query.topic) ? { kind: 'treePlan' } : { kind: 'conflict' };
  const inventory = !query.context && inventoryTool(text);
  if (inventory) return ['todos', 'guia'].includes(query.topic) ? { kind: 'inventory', tool: inventory } : { kind: 'conflict' };
  const directoryCategory = !query.context && directoryListingsIntent(text);
  if (directoryCategory) return ['todos', 'guia'].includes(query.topic)
    ? { kind: 'inventory', tool: 'directoryListings', category: directoryCategory } : { kind: 'conflict' };
  const tool = !query.context && participation !== 'report' && !potholes && platformTool(text);
  const knowledge = !query.context && (query.knowledge || knowledgeTool(text));
  if (knowledge && (!tool || query.knowledge || knowledge === 'plantings' || /^\/(admin|prefeitura)\//.test(knowledge) || ['/minhas-peticoes', '/obras-favoritas', '/arvores-da-comunidade', '/camara/64/demandas'].includes(knowledge))) {
    return ['todos', 'guia'].includes(query.topic) ? { kind: 'knowledge', tool: knowledge } : { kind: 'conflict' };
  }
  if (tool === 'municipalPetitions') return ['todos', 'guia', 'peticoes'].includes(query.topic)
    ? { kind: 'search', topics: ['peticoes'], terms: [], status: 'open', municipalPetitions: true }
    : { kind: 'conflict' };
  if (tool) return ['todos', 'guia'].includes(query.topic) || (query.topic === 'peticoes' && tool === 'sign') ? { kind: 'platform', tool } : { kind: 'conflict' };
  if (has(text, /\b(vereador(?:es)?|legislativ[oa]|ata da sessao|camara|votac(?:ao|oes)|diario oficial|empenhos?|pagamentos?|contratos?|fornecedor(?:es)?|licitacoes|gastos?)\b/)
      && !has(text, /\b(como (?:consultar|acompanhar)|guia|onde (?:vejo|consulto))\b/)) return { kind: 'unsupported' };
  if (participation !== 'report' && has(text, /\b(como (?:acompanhar|assinar|participar|pedir|solicitar|consultar)|onde (?:vejo|consulto)|lei de acesso|pedido de informacao|pedido pela lai)\b/)) return { kind: 'guide', text };
  const registration = participation === 'report' || has(text, /\b((?:registrar|abrir|fazer|criar) (?:uma |um |a )?(?:bronca|denuncia)|(?:tem|ha|encontrei|vi) (?:um |uma )?(?:buraco|vazamento|poste|lampada|lixo|esgoto)|(?:poste|lampada) (?:apagado|apagada|queimado|queimada))\b/);
  const detectedTopic = has(text, /\b(obras?|reformas?|construc(?:ao|oes)|cronogramas?)\b/) || (query.topic === 'todos' && !query.context && workStatusOnly(text) === 'stalled') ? 'obras'
    : has(text, /\b(peticao|peticoes|abaixo[ -]assinados?)\b/) ? 'peticoes'
      : reportSubject.test(text) || /\b(buracos?|iluminacao|lixo|vazamento)\b/.test(text) ? 'broncas' : null;
  const neighborhood = detectedTopic === 'broncas' || query.topic === 'broncas'
    ? neighborhoodIn(query.question) : null;
  const searchText = neighborhood ? query.question.replace(neighborhood.phrase, '') : query.question;
  const rankPhrase = /\b(?:(?:mais|maior) tempo (?:de|em) execu[çc][ãa]o|(?:h[áa] |faz )?mais tempo em andamento|mais antig[ao]s?)\b/iu;
  const oldestWork = (detectedTopic === 'obras' || query.topic === 'obras') && rankPhrase.test(searchText);
  const delayRankPhrase = /\b(?:prazos? vencidos? (?:h[áa] |a )?mais tempo|(?:h[áa] )?mais (?:tempo (?:de |em )?)?atras(?:o|ad[ao]s?)|atrasad[ao]s? (?:h[áa] |a )?mais tempo|(?:maior(?:es)?|mais longo) atraso[s]?)\b/iu;
  const longestOverdue = (detectedTopic === 'obras' || query.topic === 'obras') && delayRankPhrase.test(searchText);
  let keywords = searchText;
  for (const [phrase] of periodPhrases(normalize(keywords))) {
    const index = normalize(keywords).indexOf(phrase);
    keywords = keywords.slice(0, index) + ' ' + keywords.slice(index + phrase.length);
  }
  if (oldestWork) keywords = keywords.replace(rankPhrase, '');
  if (longestOverdue) keywords = keywords.replace(delayRankPhrase, '');
  const workTopic = (query.context?.topic || detectedTopic || query.topic) === 'obras';
  const threshold = workTopic && !query.context && workPrice(normalize(keywords));
  if (threshold?.invalid || (workTopic && !query.context && /\d\s*%/.test(text))) {
    return { kind: 'clarify', summary: 'Consigo filtrar por um limite em reais. Por exemplo, “Obras acima de R$ 1.000.000,00”.' };
  }
  if (threshold) {
    keywords = keywords.slice(0, threshold.index) + ' ' + keywords.slice(threshold.index + threshold.length);
    keywords = keywords.replace(/\b(?:custam|custaram|custando|or[çc]adas|valem|valendo)\b/giu, '');
  }
  const workStatus = workTopic && workStatusIn(normalize(keywords));
  if (workStatus) {
    const { index, term } = workStatus;
    if (!query.context && /\b(?:nao|sem)(?: (?:estao|foram|ficaram|seguem|continuam))?\s*$/.test(normalize(keywords.slice(0, index)))) {
      return { kind: 'clarify', summary: 'Qual situação das obras você quer consultar? Por exemplo, “em andamento” ou “paralisadas”.' };
    }
    keywords = keywords.slice(0, index) + ' ' + keywords.slice(index + term.length);
  }
  if (workTopic && !query.context && /\b(?:investimentos?|valor(?:es)?|custos?|percentual|porcentagem)\b/.test(text)
      && /\b(?:outras cidades|outros municipios|todas as cidades|nao concluidas|sem conclusao)\b/.test(text)) {
    return { kind: 'clarify', summary: 'Consulte uma situação de obra por vez em Floresta. Qual situação você quer consultar?' };
  }
  const workShare = !query.context && workTopic && /\b(?:percentual|porcentagem|proporcao|fracao)\b/.test(text);
  if (workShare) {
    if (threshold) return { kind: 'clarify', summary: 'Para calcular o percentual de obras por situação, retire o limite de valor.' };
    keywords = keywords.replace(/\b(?:percentual|porcentagem|propor[çc][aã]o|fra[çc][aã]o|representam|correspondem|universo)\b/giu, '');
    if (workMetric(text) || (!workStatus && !/\batras(?:o|ad[ao]s?)\b/.test(text)) || invalidWorkScope(normalize(keywords), 'share', workStatus)) {
      return { kind: 'clarify', summary: 'De qual situação das obras você quer saber a porcentagem? Por exemplo, “Qual o percentual de obras paralisadas?”' };
    }
  }
  const requestedMetric = !query.context && workTopic && !oldestWork && !longestOverdue ? workMetric(text) : null;
  const metric = threshold && requestedMetric === 'sum' && !/\b(?:somam?|total)\b/.test(text) ? null : requestedMetric;
  const workInvestment = ['sum', 'average', 'breakdown'].includes(metric);
  if (metric || threshold) {
    if (invalidWorkScope(normalize(keywords), metric, workStatus)) {
      return { kind: 'clarify', summary: 'Posso consultar valores cadastrados de obras em Floresta por situação, nome e período. Qual desses filtros você quer usar?' };
    }
    keywords = workKeywords(keywords);
    if (!workInvestment) keywords = keywords.replace(/\b(?:baratas?|caras?|maior(?:es)?|menor(?:es)?)\b/giu, '');
  }
  const words = keywords.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const terms = [...new Map(words.filter((word) => !ignored.has(normalize(word))).map((word) => [normalize(word), word])).values()].slice(0, 5);
  if (workShare && (terms.length || (workStatus && /\batras(?:o|ad[ao]s?)\b/.test(text)))) {
    return { kind: 'clarify', summary: 'Consigo calcular a proporção de obras de Floresta para uma situação por vez, usando a data de cadastro.' };
  }
  const status = workStatus?.id || (has(text, /\b(resolvid[ao]s?)\b/) ? 'resolved'
    : has(text, /\b(concluid[ao]s?)\b/) ? 'completed'
      : has(text, /\bparalisad[ao]s?\b/) ? 'stalled'
        : has(text, /\bpendentes?\b/) ? 'pending'
          : has(text, /\bprevist[ao]s?\b/) ? 'planned'
            : has(text, /\blicitad[ao]s?\b/) ? 'tendered'
              : has(text, /\binacabad[ao]s?\b/) ? 'unfinished'
                : has(text, /\babert[ao]s?\b/) ? 'open'
                  : has(text, /\bencerrad[ao]s?\b/) ? 'closed'
                    : has(text, /\bem andamento\b/) ? 'in-progress' : null);
  if (query.topic === 'guia' && !registration && !detectedTopic) return { kind: 'guide', text };
  if (detectedTopic && query.topic !== 'todos' && query.topic !== detectedTopic && !registration) return { kind: 'conflict', detectedTopic };
  const topic = registration ? 'broncas' : query.topic !== 'todos' ? query.topic : query.context?.topic || detectedTopic;
  if (!topic && !query.context && /\bquantas\b.*\bpublicas\b/.test(text)) {
    return { kind: 'clarify', missingSubject: true,
      summary: 'O que você quer contar em Floresta? Informe o tipo de registro e o critério. Por exemplo, “Quantas obras públicas estão paralisadas?”' };
  }
  if (!registration && !topic && terms.length === 0) return { kind: 'clarify' };
  const kind = registration ? 'report' : workShare ? 'workShare' : workInvestment ? 'workInvestment' : 'search';
  return { kind, price: threshold?.price, topics: topic ? [topic] : Object.keys(sources), terms, status, text, metric, oldestWork, longestOverdue, neighborhood: neighborhood?.name };
}

function sourceParams(source, query, terms, status, id) {
  const params = new URLSearchParams({ select: source.fields, ...source.filters, limit: String(id ? 1 : SOURCE_LIMIT), order: `${source.date}.desc,id.asc` });
  if (id) { params.set('id', `eq.${id}`); return params; }
  if (source.table === 'reports' && query.openReports) params.set('status', query.includeAwaiting ? 'in.(pending,in-progress,pending_resolution)' : 'in.(pending,in-progress)');
  if (source.table === 'reports' && query.reportCategory) params.set('category_id', 'eq.' + query.reportCategory);
  if (source.table === 'reports' && query.issueType) params.set('issue_type', 'eq.' + query.issueType);
  if (source.table === 'public_works' && (query.highestValue || query.lowestValue)) {
    params.set('order', query.lowestValue ? 'total_value.asc.nullslast,id.asc' : 'total_value.desc.nullslast,id.asc');
    params.set('total_value', 'gte.0');
  }
  if (source.table === 'public_works' && query.price) {
    const { op, cents } = query.price;
    params.set('total_value', op + '.' + (cents / 100).toFixed(2));
    if (op === 'lt' || op === 'lte') params.append('total_value', 'gte.0');
  }
  if (source.table === 'reports' && query.neighborhood) applyNeighborhood(params, query.neighborhood);
  if (source.table === 'public_works' && query.oldestWork) {
    params.set('order', 'start_date.asc,id.asc');
    params.set('start_date', 'lte.' + query.today);
  }
  if (source.table === 'public_works' && query.overdue) {
    params.set('expected_end_date', 'lt.' + query.today);
    params.set('status', 'neq.completed');
    if (query.longestOverdue) params.set('order', 'expected_end_date.asc,id.asc');
  }
  if (status && Object.hasOwn(source.status, status)) params.set('status', `eq.${status}`);
  const dateColumn = query.eventDate || source.date;
  if (query.from) params.append(dateColumn, 'gte.' + query.from + (dateColumn === 'end_date' ? '' : 'T00:00:00-03:00'));
  if (query.to) params.append(dateColumn, 'lte.' + query.to + (dateColumn === 'end_date' ? '' : 'T23:59:59.999999-03:00'));
  if (terms.length) {
    // Só letras entram no filtro PostgREST. O usuário nunca define colunas nem operadores.
    const filters = terms.map((term) => `or(${source.search.flatMap((field) => (
      [...new Set([term, normalize(term)])].map((variant) => `${field}.ilike.*${variant}*`)
    )).join(',')})`);
    params.set('and', `(${filters.join(',')})`);
  }
  return params;
}

function evidence(topic, row) {
  const source = sources[topic];
  return {
    id: row.id, topic, label: source.label, title: publicTitle(row.title, source.label),
    href: `${source.path}/${row.id}`, date: row.created_at ?? null,
    updatedAt: row.last_update ?? row.updated_at ?? null, status: Object.hasOwn(source.status, row.status) ? source.status[row.status] : null,
    deadline: topic === 'obras' ? row.expected_end_date ?? null : null,
    startedAt: topic === 'obras' ? row.start_date ?? null : null,
    endedAt: topic === 'obras' ? row.end_date ?? null : null,
    resolvedAt: topic === 'broncas' ? row.resolved_at ?? null : null,
    value: topic === 'obras' ? row.total_value ?? null : null,
    progress: topic === 'obras' ? row.execution_percentage ?? null : null,
    category: topic === 'broncas' ? row.category?.name ?? null : null,
  };
}

function guide(text) {
  if (has(text, /\b(informacao|lai|solicitar)\b/)) return {
    summary: 'Para pedir uma informação pública, descreva o registro que procura, indique o período e encaminhe o pedido ao canal oficial do órgão responsável.',
    guidance: 'Modelo para copiar: “Solicito acesso a [registro] sobre [assunto], referente a [período]. Se possível, peço o envio em formato digital.”',
  };
  if (has(text, /\b(assinar|assinado|peticao|peticoes)\b/)) return {
    summary: 'Abra um abaixo-assinado para ler a proposta e ver se ele aceita assinaturas.',
    actions: [{ label: 'Ver abaixo-assinados', to: '/abaixo-assinados' }],
  };
  if (has(text, /\b(obras?|reforma)\b/)) return {
    summary: 'Abra a ficha da obra para ver a situação registrada, as atualizações e os documentos publicados. Entre na sua conta para acompanhar a obra.',
    actions: [{ label: 'Ver obras públicas', to: '/obras-publicas' }],
  };
  if (has(text, /\b(camara|vereador(?:es)?|legislativ[oa])\b/)) return {
    summary: 'Use o Radar Legislativo para consultar as informações da Câmara que já foram publicadas no portal.',
    actions: [{ label: 'Abrir Radar Legislativo', to: `/camara/${TOM_CITY.id}` }],
  };
  return {
    summary: 'Abra uma bronca pública no mapa para ver as atualizações. Se você enviou uma bronca anônima, use o endereço de acompanhamento entregue após o registro.',
    actions: [defaultAction, { label: 'Ver abaixo-assinados', to: '/abaixo-assinados' }],
  };
}

function applyNeighborhood(params, name) {
  // Older records can spell the long name differently but retain the explicit neighborhood acronym.
  if (name === 'São Francisco de Assis (DNER)') params.set('or', '(neighborhood.ilike.DNER,neighborhood.ilike."* (DNER)")');
  else params.set('neighborhood', 'ilike.' + name);
}

export function createTomCivic({ supabaseUrl, anonKey, fetcher = fetch, now = () => new Date() }) {
  async function publicRequest(table, filters, count, body) {
    const response = await fetcher(supabaseUrl + '/rest/v1/' + table + '?' + new URLSearchParams(filters), {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(5500),
      headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey, ...(count && { Prefer: 'count=exact' }), ...(body && { 'Content-Type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error('Fonte indisponível');
    const total = response.headers.get('Content-Range')?.split('/').at(-1);
    if (count && !/^\d+$/.test(total || '')) throw new Error('Contagem indisponível');
    return { data: await response.json(), total: count ? Number(total) : null };
  }

  async function reportRecurrences(query, base, plan) {
    const actions = [recurrenceMap];
    if (plan.unsupported) return { ...base, kind: 'clarify', coverageGap: 'out_of_scope', actions,
      summary: 'Posso contar reincidências em Floresta nos últimos 12 meses, para toda a cidade ou por iluminação e poda de árvores. Qual recorte você quer?' };

    try {
      const { data: total } = await publicRequest('rpc/report_recurrence_count', {}, false, {
        p_city: Number(TOM_CITY.id), p_category: plan.category, p_from: query.from || null, p_to: query.to || null,
      });
      if (!Number.isSafeInteger(total) || total < 0) throw new Error('Contagem indisponível');
      const category = { iluminacao: ' de iluminação', poda: ' de poda de árvores' }[plan.category] || '';
      const reports = total === 1 ? '1 bronca pública reincidente' : `${total.toLocaleString('pt-BR')} broncas públicas reincidentes`;
      const period = query.from || query.to ? ' no período selecionado' : ' nos últimos 12 meses';
      return { ...base, kind: 'search', reportInsight: true, actions,
        counts: [{ topic: 'broncas', total }],
        summary: `O mapa identificou ${reports}${category} em Floresta${period}.`,
        limitation: 'São novos relatos sobre o mesmo defeito no mesmo poste ou o mesmo serviço na mesma árvore, após uma resolução. A contagem cobre registros dos últimos 12 meses.' };
    } catch {
      return { ...base, kind: 'search', actions, retryable: true,
        summary: 'Não consegui confirmar a quantidade de reincidências agora. Tente novamente em instantes.' };
    }
  }

  async function scanPublicRows(table, params, onRow) {
    params.set('order', 'id.asc');
    params.set('limit', '500');
    let scanned = 0, total;
    let lastId = '';
    // Move by ID so a changing offset never counts the same row twice.
    for (let page = 0; page < 20; page++) {
      const result = await publicRequest(table, params, page === 0);
      if (page === 0) total = result.total;
      for (const row of result.data) {
        if (!UUID.test(row.id) || row.id <= lastId) throw new Error('Registro inválido ou repetido');
        lastId = row.id;
        onRow(row);
      }
      scanned += result.data.length;
      if (scanned === total) return total;
      if (!result.data.length || scanned > total) break;
      params.set('id', 'gt.' + result.data.at(-1).id);
    }
    throw new Error('Consulta incompleta');
  }

  async function workShareAnswer(query, base, plan) {
    const source = sources.obras;
    const actions = [{ label: 'Ver obras públicas', to: source.path }];
    const params = sourceParams(source, { ...query, overdue: false }, [], null);
    params.set('select', 'id,status,expected_end_date');
    let count = 0;
    try {
      const total = await scanPublicRows(source.table, params, row => {
        const matches = query.overdue
          ? row.status && row.status !== 'completed' && row.expected_end_date && row.expected_end_date < query.today
          : row.status === plan.status;
        if (matches) count++;
      });
      const condition = query.overdue ? 'com prazo vencido e sem conclusão registrada' : 'com situação “' + source.status[plan.status] + '”';
      const group = query.from || query.to ? 'cadastradas no período em Floresta' : 'cadastradas em Floresta';
      const rate = total && (count / total).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 2 });
      const summary = total ? rate + ' das obras ' + group + ' estão ' + condition + ' (' + count + ' de ' + total + ').'
        : 'Não há obras ' + group + ' para calcular a porcentagem.';
      return { ...base, kind: 'search', actions, summary, share: { count, total },
        resultSets: count ? [{ ...resultSetFor('obras', query, [], plan.status), total: count }] : [],
        limitation: 'A proporção considera a situação atual das fichas públicas do Trombone Cidadão.' };
    } catch {
      return { ...base, kind: 'search', actions, retryable: true, summary: 'Não consegui confirmar a porcentagem de obras. Tente novamente.' };
    }
  }

  async function workInvestmentAnswer(query, base, plan) {
    const { status, terms } = plan;
    const source = sources.obras;
    const actions = [{ label: 'Ver obras públicas', to: source.path }];
    if (status && !Object.hasOwn(source.status, status)) return { ...base, kind: 'clarify', actions,
      summary: 'Qual situação das obras você quer consultar? Por exemplo, “em andamento” ou “concluídas”.' };
    const filters = sourceParams(source, query, terms, status);
    const items = [];
    const values = workValues(source.status);
    try {
      const total = await scanPublicRows(source.table, filters, row => {
        if (values.add(row) && items.length < SOURCE_LIMIT) items.push(evidence('obras', row));
      });
      const place = [
        status && 'com situação “' + source.status[status] + '”',
        query.overdue && 'com prazo vencido',
        query.price && 'com valor ' + priceLabel(query.price),
        terms.length && 'com os termos “' + terms.join(' ') + '” no título ou na descrição',
        'em Floresta',
        base.period.basis ? 'com término no período consultado' : (query.from || query.to) && 'com cadastro no período consultado',
      ].filter(Boolean).join(' ');
      return { ...base, kind: 'search', actions, items, ...values.describe(plan.metric, total, place),
        resultSets: total ? [{ ...resultSetFor('obras', query, terms, status, base.period.basis), total }] : [],
        limitation: 'A soma cobre o valor cadastrado nas fichas do Trombone Cidadão. Os pagamentos efetivos e o investimento total da Prefeitura devem ser consultados no Portal da Transparência.' };
    } catch {
      return { ...base, kind: 'search', actions, retryable: true,
        summary: 'Não consegui confirmar a soma dos valores cadastrados das obras. Tente novamente em instantes.' };
    }
  }

  async function countUnlitPoles(query, base, text) {
    const place = neighborhoodIn(query.question);
    const neighborhood = query.registeredArea || place?.name;
    const scope = normalize(place ? query.question.replace(place.phrase, '') : query.question);
    if (/\b(?:em|municipio de|cidade de) (?!floresta\b|toda a cidade\b|nossa cidade\b|minha cidade\b|nosso municipio\b|\d{4}\b)\p{L}+/u.test(scope)
        || /\b(rua|avenida|resolvid[oa]s?|consertad[oa]s?)\b/.test(scope)
        || (query.context && !/\b(cidade|municipio|floresta)\b/.test(text))) {
      return { ...base, kind: 'clarify', coverageGap: 'out_of_scope', summary: 'Consigo contar os postes com bronca pública ainda aberta em Floresta. Consulte a cidade inteira ou informe o bairro. Para um intervalo de cadastro, use os filtros de data.' };
    }
    const filters = { ...query, neighborhood, openReports: true, reportCategory: 'iluminacao', issueType: 'lamp_off' };
    const params = sourceParams(sources.broncas, filters, [], null, null);
    params.set('select', 'id,pole_id,title,created_at,status');
    const poles = new Set();
    const items = [];
    let unidentified = 0;
    try {
      const total = await scanPublicRows('reports', params, (row) => {
        if (row.pole_id == null) unidentified++;
        else poles.add(String(row.pole_id));
        if (items.length < SOURCE_LIMIT) items.push(evidence('broncas', row));
      });
      const place = neighborhood ? ' no bairro ' + neighborhood + ', em Floresta' : ' em Floresta';
      const dated = Boolean(query.from || query.to);
      const reports = total === 1 ? '1 bronca pública por lâmpada apagada continua aberta' : `${total} broncas públicas por lâmpada apagada continuam abertas`;
      const summary = total
        ? `${dated ? 'Das broncas cadastradas no período, ' : ''}${reports}${place}. ${poles.size} ${poles.size === 1 ? 'poste identificado' : 'postes identificados'} e ${unidentified} ${unidentified === 1 ? 'bronca' : 'broncas'} sem poste vinculado.`
        : `Nenhuma bronca pública${dated ? ' cadastrada no período' : ''} por lâmpada apagada consta aberta${place}.`;
      return { ...base, kind: 'search', summary, items, actions: [defaultAction], neighborhood,
        lighting: { identifiedPoles: poles.size, openReports: total, unlinkedReports: unidentified },
        resultSets: total ? [{ ...resultSetFor('broncas', filters, [], null), total }] : [],
        limitation: 'A contagem considera broncas aprovadas, pendentes ou em andamento, na data da consulta. Cada poste cadastrado conta uma vez. O total exato de luminárias apagadas exige confirmação em campo.' };
    } catch { /* A consulta deve indicar indisponibilidade, nunca zero por erro. */ }
    return { ...base, kind: 'search', summary: 'Não foi possível confirmar a contagem de postes nesta consulta.', retryable: true, actions: [defaultAction] };
  }

  async function reportInsights(query, base, insight) {
    const { dimension, status, category, area, unsupported } = insight;
    if (unsupported) return { ...base, kind: 'clarify', coverageGap: 'out_of_scope', reportInsight: true,
      summary: 'Posso comparar o volume de broncas públicas em Floresta por bairro, categoria ou situação. Qual recorte você quer consultar?' };
    const basis = status === 'resolved' && insight.basis !== 'cadastro' && (query.from || query.to) ? 'resolução' : '';
    if (basis) base.period.basis = basis;
    const fmt = value => value.toLocaleString('pt-BR');
    const categoryName = reportInsightCategories[category];
    try {
      const neighborhoods = dimension === 'neighborhood' || area
        ? (await publicRequest('bairros', { select: 'name', city_id: 'eq.' + TOM_CITY.id, limit: '1000' })).data : [];
      const neighborhood = area ? registeredNeighborhood(area, neighborhoods) : undefined;
      if (area && !neighborhood) return { ...base, kind: 'clarify', reportInsight: true,
        summary: `Não encontrei “${area}” no cadastro de bairros de Floresta. Qual bairro você quer consultar?` };
      const filters = { ...query, neighborhood, openReports: status === 'open', includeAwaiting: status === 'open',
        reportCategory: category || undefined, eventDate: basis && eventDates[basis] };
      const exactStatus = status === 'open' ? undefined : status;
      const params = sourceParams(sources.broncas, filters, [], exactStatus);
      const groupField = { duration: 'created_at,resolved_at', neighborhood: 'neighborhood', category: 'category_id,category:categories(name)', status: 'status', rate: 'status' }[dimension];
      const counts = new Map();
      let unclassified = 0;
      let elapsed = 0;
      params.set('select', groupField ? 'id,' + groupField : 'id');
      if (!groupField) params.set('limit', '1');
      const total = groupField ? await scanPublicRows('reports', params, row => {
        if (dimension === 'duration') {
          const duration = Date.parse(row.resolved_at) - Date.parse(row.created_at);
          if (Number.isFinite(duration) && duration >= 0) elapsed += duration;
          else unclassified++;
          return;
        }
        const label = dimension === 'neighborhood' ? registeredNeighborhood(row.neighborhood, neighborhoods)
          : dimension === 'category' ? publicTitle(row.category?.name, reportInsightCategories[row.category_id])
            : row.status || 'unknown';
        if (label) counts.set(label, (counts.get(label) || 0) + 1);
        else unclassified++;
      }) : (await publicRequest('reports', params, true)).total;
      if (!total && category) {
        const { data } = await publicRequest('categories', { select: 'id', id: 'eq.' + category, limit: 1 });
        if (data[0]?.id !== category) return { ...base, kind: 'clarify', reportInsight: true,
          summary: 'Não encontrei a categoria “' + categoryName + '” no cadastro. Consulte as categorias disponíveis no mapa de broncas.', actions: [defaultAction] };
      }
      const sorted = [...counts].sort(([a, one], [b, two]) => two - one || a.localeCompare(b, 'pt-BR'));
      const leaders = sorted.filter(([, count]) => count === sorted[0]?.[1]);
      const nameReports = count => {
        const label = count === 1 ? 'bronca pública' : 'broncas públicas';
        const state = count === 1 ? reportInsightStatus(status).replace(/^(resolvida|pendente|aberta)s$/, '$1') : reportInsightStatus(status);
        return [label, state, categoryName && 'de ' + categoryName.toLowerCase()].filter(Boolean).join(' ');
      };
      const place = neighborhood ? ' no bairro ' + neighborhood : ' em Floresta';
      const resolved = counts.get('resolved') || 0;
      let summary = total ? `${fmt(total)} ${nameReports(total)}${place}.` : `Nenhuma ${nameReports(1)}${place} neste recorte.`;
      let ranking = [];
      if (dimension === 'duration') {
        const valid = total - unclassified;
        const days = valid && (elapsed / valid / 86400000).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        summary = valid && valid * 2 < total
          ? `Só ${valid} de ${total} ${nameReports(total)}${place} ${valid === 1 ? 'tem' : 'têm'} datas válidas. Nesse grupo, a média foi de ${days} ${days === '1' ? 'dia' : 'dias'}. Essa média pode não representar o conjunto das broncas.`
          : valid
          ? `O tempo médio de resolução${place} foi de ${days} dias, considerando ${valid} de ${total} ${nameReports(total)}.`
          : 'Não encontrei broncas resolvidas com datas válidas para calcular o tempo médio' + place + '.';
        if (unclassified) {
          summary += ' ' + fmt(unclassified) + (unclassified === 1 ? ' ficha ficou' : ' fichas ficaram')
            + ' fora do cálculo por falta de datas válidas.';
        }
      } else if (total && ['neighborhood', 'category'].includes(dimension)) {
        const group = dimension === 'neighborhood' ? 'bairros' : 'categorias';
        ranking = sorted.slice(0, SOURCE_LIMIT).map(([label, count]) => ({ label, value: fmt(count) }));
        if (leaders.length === 1) summary = `${leaders[0][0]} lidera${neighborhood ? place : ''} com ${fmt(leaders[0][1])} ${nameReports(leaders[0][1])}.`;
        else if (leaders.length > 1) summary = `Há empate entre ${leaders.length} ${group}${neighborhood ? place : ''}, com ${fmt(leaders[0][1])} ${nameReports(leaders[0][1])} em cada ${dimension === 'neighborhood' ? 'um' : 'uma'}.`;
        else summary = `O portal registra ${fmt(total)} ${nameReports(total)} sem ${dimension === 'neighborhood' ? 'bairro identificado' : 'categoria identificada'}.`;
      } else if (total && dimension === 'status') {
        const labels = { pending: 'Pendentes', 'in-progress': 'Em andamento', pending_resolution: 'Aguardando confirmação', resolved: 'Resolvidas' };
        const other = total - Object.keys(labels).reduce((sum, key) => sum + (counts.get(key) || 0), 0);
        ranking = Object.entries(labels).map(([key, label]) => ({ label, value: fmt(counts.get(key) || 0) }));
        if (other) ranking.push({ label: 'Outras situações', value: fmt(other) });
      } else if (total && dimension === 'rate') {
        const rate = (resolved / total).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
        summary = `${rate} de resolução${place}. ${fmt(resolved)} de ${fmt(total)} ${nameReports(total)} com situação “Resolvida”.`;
      }
      const undisplayed = sorted.length > SOURCE_LIMIT && ['neighborhood', 'category'].includes(dimension);
      const criterion = [
        category === 'buracos' ? 'A contagem é de broncas públicas aprovadas na categoria Buracos, sem as marcadas como duplicadas. Vários relatos podem se referir ao mesmo buraco.' : '',
        status === 'open' ? 'Inclui broncas pendentes, em andamento e aguardando confirmação.' : '',
        dimension === 'duration' ? 'A média usa o intervalo entre cadastro e resolução das fichas com datas válidas.' : unclassified ? `${fmt(unclassified)} sem ${dimension === 'neighborhood' ? 'bairro identificado' : 'categoria identificada'} ${unclassified === 1 ? 'ficou' : 'ficaram'} fora do ranking.` : '',
        undisplayed ? `Mostrando ${SOURCE_LIMIT} de ${fmt(sorted.length)} ${dimension === 'neighborhood' ? 'bairros' : 'categorias'}.` : '',
        dimension === 'rate' ? 'A proporção usa a situação atual das broncas cadastradas no período selecionado.' : '',
      ].filter(Boolean).join(' ');
      return { ...base, kind: 'search', reportInsight: true, reportTotal: total,
        ...(dimension === 'duration' && { duration: { valid: total - unclassified, excluded: unclassified, elapsedMs: elapsed } }), summary, ranking, actions: total ? [] : [defaultAction],
        scope: { tool: 'reportInsights', dimension, status, category, area, ...base.period, basis: basis || 'cadastro' },
        resultSets: total ? [{ ...resultSetFor('broncas', filters, [], exactStatus, basis || undefined), total, sourceLabel: 'Mapa de Broncas', categoryLabel: categoryName }] : [],
        limitation: criterion,
      };
    } catch {
      return { ...base, kind: 'search', reportInsight: true, summary: 'O Mapa de Broncas está indisponível para esta consulta. Tente novamente em instantes.', retryable: true, actions: [defaultAction] };
    }
  }

  async function read(topic, query, terms = [], status = null, id = null) {
    const source = sources[topic];
    const params = sourceParams(source, query, terms, status, id);
    const response = await fetcher(`${supabaseUrl}/rest/v1/${source.table}?${params}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Prefer: 'count=exact' },
      signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) throw new Error(`Falha em ${topic} (${response.status})`);
    const rows = (await response.json()).filter((row) => UUID.test(row.id));
    const totalHeader = response.headers.get('Content-Range')?.split('/').at(-1);
    return { topic, total: /^\d+$/.test(totalHeader ?? '') ? Number(totalHeader) : null, items: rows.map((row) => evidence(topic, row)) };
  }

  return async function answer(query) {
    const original = query;
    const today = tomToday(now());
    if (query.resultSet) {
      const { topic, terms, status, basis, order, asOf } = query.resultSet;
      const params = sourceParams(sources[topic], {
        ...query.resultSet, today: asOf && asOf < today ? asOf : today, eventDate: basis && eventDates[basis],
        lowestValue: order === 'lowest', highestValue: order === 'value', oldestWork: order === 'start', longestOverdue: order === 'deadline',
      }, terms, status);
      params.set('offset', String((query.page - 1) * RESULT_PAGE_SIZE));
      params.set('limit', String(RESULT_PAGE_SIZE));
      const { data, total } = await publicRequest(sources[topic].table, params, true);
      return { items: data.map(row => evidence(topic, row)), total, page: query.page, pageSize: RESULT_PAGE_SIZE };
    }
    const comparing = !query.context && /^(?:compare|comparar|faça uma comparação)\b/i.test(query.question);
    if (comparing) {
      query = { ...query, question: query.question.replace(/\b(20\d{2}) (e|com|versus) (20\d{2})\b/i, '$1 $2 em $3') };
    }
    const text = normalize(query.question);
    const periods = periodPhrases(text);
    const { from: inferredFrom = '', to: inferredTo = '' } = periods.length ? tomPeriod(periods[0][0], today) || {} : {};
    if (comparing) {
      const base = { id: crypto.randomUUID(), city: TOM_CITY, period: { from: '', to: '' }, retrievedAt: now().toISOString(), items: [], actions: [] };
      return compareTomPeriods(query, base, periods, today, answer, planTomQuery);
    }
    if (!query.context && inferredFrom && (!query.from || query.from === inferredFrom) && (!query.to || query.to === inferredTo)) {
      query = { ...query, from: inferredFrom, to: inferredTo };
    }
    const plan = planTomQuery(query);
    if (query.registeredArea) plan.neighborhood = query.registeredArea;
    query = { ...query, neighborhood: plan.neighborhood, today, overdue: plan.longestOverdue || /\batras(?:o|ad[ao]s?)\b/.test(text), longestOverdue: plan.longestOverdue };
    if (plan.oldestWork && !query.context) {
      query.oldestWork = true;
      if (!plan.status && /\b(execucao|andamento)\b/.test(text)) plan.status = 'in-progress';
    }
    if (!query.context && plan.topics?.length === 1 && plan.topics[0] === 'broncas' && plan.status === 'open') {
      query.openReports = true;
      query.includeAwaiting = true;
      plan.status = null;
    } else if (!query.context && plan.topics?.length === 1 && plan.topics[0] === 'broncas' && /\bnao (?:foram |estao )?resolvid[ao]s?\b/.test(text)) {
      query.openReports = true;
      query.includeAwaiting = true;
      plan.status = null;
      plan.terms = plan.terms.filter(term => normalize(term) !== 'nao');
    }
    query.price = plan.price;
    query.highestValue = plan.metric === 'maximum';
    query.lowestValue = plan.metric === 'minimum';
    const base = { id: crypto.randomUUID(), kind: plan.kind, city: TOM_CITY, period: { from: query.from, to: query.to }, retrievedAt: now().toISOString(), items: [], actions: [] };
    if (plan.greeting) return { ...base, kind: 'guide', capabilities: true, knowledgeVersion: 2,
      summary: `${plan.greeting}! Sou o Tom. Como posso ajudar?` };
    if (plan.kind === 'conflict') return { ...base, kind: 'clarify', summary: 'O assunto da pergunta difere do tema selecionado. Selecione “Todos os temas” para consultar outro assunto.' };
    if (needsTomLocation(query, plan)) {
      const topic = plan.kind === 'lightingCount' ? 'lighting' : plan.topics?.length === 1 ? plan.topics[0] : '';
      if (topic === 'lighting' || (topic === 'broncas' && plan.terms.every(t => ['rua','bairro','perto','casa','localizacao'].includes(normalize(t))))) {
        return { ...base, kind: 'clarify', scope: { topic, status: ({ open: 'abertas', pending: 'pendentes', resolved: 'resolvidas', 'in-progress': 'em andamento' })[plan.status] || '',
          term: '', awaitingArea: true, ...base.period },
          summary: 'Não tenho sua localização. Posso consultar por bairro em Floresta. Qual é o bairro? Basta dizer o nome, como “Centro”.' };
      }
      return { ...base, kind: 'clarify', summary: topic === 'obras'
        ? 'Não consigo medir a distância até uma obra. Informe o nome da obra ou um termo do título para pesquisar em Floresta.'
        : 'Não tenho sua localização. Repita a pergunta com o nome do bairro em Floresta, sem enviar seu endereço pessoal.' };
    }
    const reportInsight = plan.kind === 'reportInsights' ? { reportInsight: true } : {};
    if (!query.context && ['search', 'publicSearch', 'workInvestment', 'workShare', 'lightingCount', 'reportInsights', 'reportRecurrences', 'platform', 'knowledge', 'inventory'].includes(plan.kind) && periods.length > 1) return { ...base, ...reportInsight, kind: 'clarify', summary: 'Qual período você quer consultar primeiro? Use um intervalo por pergunta.' };
    if (!query.openReports && ['search', 'workInvestment'].includes(plan.kind) && /\b(?:nao|sem)\s+(?:foram\s+|estao\s+)?(?:resolvid|concluid|paralisad)/.test(text)) return { ...base, kind: 'clarify', summary: 'Qual situação deseja consultar? Para broncas, escolha pendentes ou em andamento. Para obras, você pode consultar, por exemplo, as previstas ou paralisadas.' };
    if (!query.context && (inferredFrom || query.periodBasis) && plan.topics?.length === 1 && !/\bcadastrad/.test(text)) {
      const resolved = plan.topics[0] === 'broncas' && plan.status === 'resolved';
      const completed = plan.kind !== 'workShare' && plan.topics[0] === 'obras' && plan.status === 'completed';
      if (resolved || completed) {
        query.eventDate = resolved ? 'resolved_at' : 'end_date';
        base.period.basis = resolved ? 'resolução' : 'término';
      }
    }
    if (!query.context && inferredFrom && ((original.from && original.from !== inferredFrom) || (original.to && original.to !== inferredTo))) return { ...base, ...reportInsight, kind: 'clarify', summary: 'O período da pergunta difere do filtro. Ajuste as datas ou retire o período da pergunta.' };
    if (plan.kind === 'publicSearch') return { ...base, ...await publicSearchAnswer(plan.search, query, publicRequest) };
    if (plan.kind === 'workShare') return workShareAnswer(query, base, plan);
    if (plan.kind === 'workInvestment') return workInvestmentAnswer(query, base, plan);
    if (plan.kind === 'platform') return { ...base, ...await answerPlatform(plan.tool, query, text, publicRequest) };
    if (plan.kind === 'treePlan') return { ...base, platformKnowledge: true, treePlanAnswer: true, ...await answerTreePlan(query, text, publicRequest) };
    if (plan.kind === 'inventory') {
      const answer = plan.tool === 'rentalValues' ? rentalValueAnswer(plan.mode, query, text, publicRequest)
        : plan.tool === 'directoryListings' ? directoryListingsAnswer(plan.category, query, text, publicRequest)
          : inventoryAnswer(plan.tool, query, text, publicRequest);
      return { ...base, knowledgeVersion: 2, ...await answer };
    }
    if (plan.kind === 'knowledge') {
      const scope = { tool: plan.tool === 'plantingCriteria' ? 'plantings' : plan.tool };
      if (plan.tool === 'plantings' && query.from && query.to && query.from.endsWith('-01-01')
          && query.to === query.from.slice(0, 4) + '-12-31') scope.year = Number(query.from.slice(0, 4));
      return { ...base, knowledgeVersion: 2, scope, ...await knowledgeAnswer(plan.tool, query, text, publicRequest) };
    }
    if (plan.kind === 'lightingCount') return countUnlitPoles(query, base, text);
    if (plan.kind === 'reportInsights') return reportInsights(query, base, plan.insight);
    if (plan.kind === 'reportRecurrences') return reportRecurrences(query, base, plan);
    if (plan.guide) return { ...base, ...plan.guide };
    if (plan.kind === 'capabilities') return { ...base, kind: 'guide', capabilities: true, knowledgeVersion: 2,
      platformKnowledge: true, summary: 'Consulte broncas, obras, aluguéis, votações, árvores e o Guia da Cidade de Floresta. Posso comparar períodos, calcular valores de obras e medir o tempo médio de resolução de broncas. Também posso orientar sobre como registrar e acompanhar broncas, usar o mapa, acessar sua conta e participar de petições.',
      suggestions: ['Quais bairros têm mais broncas?', 'Quanto custam os aluguéis da prefeitura?', 'O que foi votado na última sessão da Câmara?', 'Como editar minha bronca?'],
    };
    if (plan.kind === 'guide') return { ...base, ...(plan.usage ? usageAnswer(plan.usage) : guide(plan.text)) };
    if (plan.kind === 'reportIdentity') return { ...base, kind: 'guide', scope: { tool: 'reportSubmission' },
      actions: [{ ...newReportAction, label: 'Abrir formulário de bronca' }],
      summary: 'Em Floresta, você pode enviar uma bronca anonimamente sem criar conta. Preencha o formulário e escolha “Enviar anonimamente” na última etapa.',
      guidance: 'A opção sem conta aparece para ocorrências na área de Floresta. Complete a verificação e guarde o link privado de acompanhamento. Se você já entrou na sua conta, a opção “Anônimo” oculta seu nome na publicação.' };
    if (plan.kind === 'emergency') return { ...base, summary: 'Diante de risco imediato, procure o serviço oficial de emergência da sua região.' };
    if (plan.kind === 'unsupported') {
      if (spending.test(text)) return {
        ...base,
        summary: 'Para confirmar o que a prefeitura pagou, procure as despesas no Portal da Transparência de Floresta, pelo período e pelo objeto.',
        guidance: /\b(?:obras?|reformas?|construc(?:ao|oes))\b/.test(text) ? 'O Tom consulta o valor cadastrado na ficha da obra. Os valores pagos devem ser conferidos nas bases da Prefeitura de Floresta.' : undefined,
        actions: [{ label: 'Abrir dados da Prefeitura', to: 'https://floresta.pe.gov.br/dados-abertos/', external: true }],
      };
      if (/\b(internacoes?|prontuarios?|dados de pacientes)\b/.test(text)) return { ...base, summary: 'Registros de internação e prontuários estão fora das fontes consultadas pelo Tom.' };
      return { ...base, coverageGap: 'out_of_scope', summary: 'Essa fonte ainda está fora da cobertura do Tom.', actions: /camara|vereador|legislativ|sessao|votac/.test(text) ? [{label:'Consultar Radar Legislativo', to:'/camara/' + TOM_CITY.id}] : [] };
    }
    if (plan.kind === 'clarify') {
      const periodOnly = periodContinuation(query.question);
      return { ...base, ...(plan.pavementChoice && { scope: { tool: 'pavementChoice', ...base.period } }),
        ...((!plan.summary || plan.missingSubject) && !periodOnly && { coverageGap: 'clarification' }),
        ...(plan.missingSubject && { guidance: 'Inclua somente o assunto e o recorte da consulta.' }),
        summary: plan.summary || (periodOnly
          ? 'Qual assunto você quer consultar nesse período? Por exemplo, “postes apagados” ou “broncas resolvidas”.'
          : 'Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.') };
    }

    if (plan.kind === 'search' && !query.context && plan.topics.length === 1 && plan.topics[0] === 'peticoes') {
      base.actions = [{ label: 'Ver todas as campanhas', to: '/abaixo-assinados' }];
      base.guidance = 'O recorte de Floresta inclui campanhas vinculadas a broncas públicas aprovadas do município. A listagem geral da plataforma também inclui outras campanhas.';
      if (/\b(?:mais assinaturas|maior (?:numero|quantidade) de assinaturas|mais assinad[ao]s?)\b/.test(text)) {
        const params = sourceParams(sources.peticoes, query, query.petitionTerms || [], plan.status);
        params.set('select', 'id,title,signatures(count),report:reports!inner(city_id)');
        params.set('signatures.email', 'ilike.*@*.*');
        params.set('limit', '1000');
        try {
          const { data, total } = await publicRequest('petitions', params, true);
          if (total !== data.length) throw new Error('Acervo parcial');
          if (!total) return { ...base, summary: 'Nenhuma campanha foi encontrada nesse recorte municipal para comparar assinaturas.' };
          const count = row => row.signatures[0].count;
          data.sort((a,b) => count(b) - count(a));
          const first = data[0];
          return { ...base, summary: `“${publicTitle(first.title, 'Abaixo-assinado')}” está no topo do recorte com ${count(first)} assinaturas.`, items: data.slice(0, SOURCE_LIMIT).map(row => evidence('peticoes', row)) };
        } catch { return { ...base, summary: 'Não consegui confirmar a classificação por assinaturas. Consulte as campanhas na listagem geral.' }; }
      }
    }

    const contextual = query.context && plan.kind === 'search';
    const pending = contextual
      ? [read(query.context.topic, query, [], null, query.context.id)]
      : plan.topics.filter((topic) => !plan.status || Object.hasOwn(sources[topic].status, plan.status))
        .map((topic) => read(topic, query, plan.terms, plan.status));
    const outcomes = await Promise.allSettled(pending);
    const results = outcomes.filter((outcome) => outcome.status === 'fulfilled').map((outcome) => outcome.value);
    const unavailable = outcomes.filter((outcome) => outcome.status === 'rejected').length;
    const items = results.flatMap((result) => result.items);
    const counts = results.filter((result) => result.total !== null).map(({ topic, total }) => ({ topic, total }));
    if (plan.kind === 'report') {
      const category = has(plan.text, /\bburacos?\b/) ? reportInsightCategories.buracos
        : has(plan.text, /\b(poste|lampada|iluminacao)\b/) ? reportInsightCategories.iluminacao
          : has(plan.text, /\b(lixo|entulho)\b/) ? reportInsightCategories.limpeza : null;
      return { ...base, items: plan.terms.length ? items : [], actions: [newReportAction], category, scope: { tool: 'reportSubmission' },
        summary: 'Informe a rua ou um ponto de referência e descreva o problema. No formulário, confirme a categoria, marque o local e revise a bronca antes do envio.',
        limitation: unavailable ? 'A busca por broncas parecidas está temporariamente indisponível.' : null };
    }
    const limitation = unavailable ? 'Parte das fontes ficou indisponível nesta consulta.'
      : has(plan.text, /\batras(?:o|ad[ao]s?)\b/) ? 'O prazo cadastrado, por si só, é insuficiente para confirmar atraso.'
        : 'A consulta cobre os registros públicos disponíveis no Trombone Cidadão.';
    if (!items.length && !unavailable && query.price && counts[0]?.total === 0) {
      const state = plan.status ? ' com situação “' + sources.obras.status[plan.status] + '”' : '';
      const period = query.from || query.to ? ' no período selecionado' : '';
      return { ...base, counts, summary: `Encontrei 0 obras${state} com valor cadastrado ${priceLabel(query.price)} em Floresta${period} para os filtros consultados.`, limitation };
    }
    if (!items.length && !unavailable && (query.lowestValue || query.highestValue)) {
      return { ...base, counts, summary: 'Não encontrei obras com valor cadastrado válido nesse recorte para comparar.', limitation };
    }
    if (!items.length && !unavailable && !contextual && plan.topics.length === 1 && plan.topics[0] === 'obras'
        && plan.status && !plan.terms.length && counts[0]?.total === 0 && !query.oldestWork && !query.longestOverdue && !query.overdue) {
      return { ...base, counts, summary: `O portal registra 0 obras com situação “${sources.obras.status[plan.status]}” em Floresta${query.from || query.to ? ' no período selecionado' : ''}.`, limitation };
    }
    if (!items.length) return {
      ...base, counts, neighborhood: plan.neighborhood, retryable: Boolean(unavailable),
      ...(!unavailable && !contextual && plan.terms.length > 0 && counts.length > 0
        && plan.topics[0] !== 'peticoes' && !query.oldestWork && !base.period.basis && { coverageGap: 'no_match' }),
      summary: unavailable && !results.length ? 'As fontes estão temporariamente indisponíveis. Tente outra vez em instantes.'
        : contextual ? 'Esse registro não está disponível na base pública do município piloto.'
          : plan.topics.length === 1 && plan.topics[0] === 'peticoes' ? 'Encontrei 0 abaixo-assinados no recorte municipal consultado.'
          : query.oldestWork ? 'Não encontrei obras nesse recorte com data de início real informada até hoje. Sem essa data, não consigo identificar a mais antiga.'
          : base.period.basis ? `Nenhuma ficha pública corresponde ao recorte com data de ${base.period.basis} informada nesse período. Fichas sem essa data ficam fora da contagem.`
            : 'Nenhum registro público corresponde aos filtros consultados. Tente outro termo ou amplie o período.', limitation,
    };
    const resultSets = contextual ? [] : counts.filter(({ total }) => total > 0).map(({ topic, total }) => ({
      ...resultSetFor(topic, query, plan.terms, plan.status, base.period.basis), total,
    }));
    const first = items[0];
    let ranking;
    let summary;
    if (contextual) {
      summary = first.status ? `A situação registrada de “${first.title}” é ${first.status.toLocaleLowerCase('pt-BR')}.` : `A ficha de “${first.title}” está sem situação informada.`;
      if (/\b(valor|custo|quanto)\b/.test(text) && first.topic === 'obras') summary = first.value == null ? 'O valor da obra não foi informado na ficha.' : `O valor cadastrado para “${first.title}” é ${Number(first.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`;
      if (/\b(prazo|atraso|atrasad[ao]|entrega)\b/.test(text) && first.topic === 'obras') summary = first.deadline ? `O prazo cadastrado para “${first.title}” é ${first.deadline.slice(0, 10).split('-').reverse().join('/')}.` : 'A ficha da obra não informa um prazo de entrega.';
    } else if (query.longestOverdue) {
      const plural = /\b(quais|obras)\b/.test(text);
      const leaders = plural ? items.slice(0, 3) : items.filter(item => item.deadline === first.deadline);
      const ranked = leaders.map(item => {
        const date = item.deadline.slice(0, 10);
        const days = (Date.parse(today) - Date.parse(date)) / 86400000;
        return `“${item.title}” tinha prazo em ${date.split('-').reverse().join('/')} (há ${days.toLocaleString('pt-BR')} ${days === 1 ? 'dia' : 'dias'}).`;
      });
      ranking = leaders.map(item => {
        const days = (Date.parse(today) - Date.parse(item.deadline.slice(0, 10))) / 86400000;
        return { label: item.title, href: item.href, value: `${days.toLocaleString('pt-BR')} ${days === 1 ? 'dia' : 'dias'} após o prazo` };
      });
      summary = ['Entre as obras sem conclusão registrada, estes são os prazos vencidos há mais tempo.', ...ranked].join(' ');
    } else if (query.oldestWork) {
      const days = (Date.parse(today) - Date.parse(first.startedAt)) / 86400000;
      const group = query.overdue ? 'Entre as obras com prazo vencido' : plan.status ? `Entre as obras com situação “${sources.obras.status[plan.status]}”` : 'Entre as obras consultadas';
      summary = `${group}, “${first.title}” tem a data de início real mais antiga registrada: ${first.startedAt.split('-').reverse().join('/')}, há ${days.toLocaleString('pt-BR')} ${days === 1 ? 'dia' : 'dias'}. Só entram na comparação as fichas com início informado.`;
    } else if ((query.highestValue || query.lowestValue) && first.value != null) {
      const value = Number(first.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      summary = `“${first.title}” tem o ${query.lowestValue ? 'menor' : 'maior'} valor cadastrado no recorte, de ${value}. As fichas estão em ordem de valor e incluem apenas obras com esse campo preenchido.`;
    } else if (counts.length === 1 && !unavailable) {
      const { topic, total } = counts[0];
      const labels = { obras: ['obra', 'obras'], broncas: ['bronca', 'broncas'], peticoes: ['abaixo-assinado', 'abaixo-assinados'] };
      const state = sources[topic].status[plan.status];
      const qualifier = query.openReports ? (query.includeAwaiting ? (total === 1 ? ' aberta' : ' abertas') : ' pendentes ou em andamento') : query.overdue && topic === 'obras' ? ' com prazo cadastrado vencido e sem situação de concluída' : state ? ` com situação “${state}”` : '';
      const period = base.period.basis ? `, com data de ${base.period.basis} no período solicitado` : '';
      summary = `O portal registra ${total.toLocaleString('pt-BR')} ${labels[topic][Number(total !== 1)]}${qualifier} em Floresta${plan.neighborhood ? ', no bairro ' + plan.neighborhood : ''}${period}.`;
    } else summary = 'Encontrei registros públicos para a sua busca. As fichas abaixo mostram a origem de cada resultado.';
    if (query.price) summary += ' Filtro de valor cadastrado ' + priceLabel(query.price) + '.';
    return { ...base, items, counts, resultSets, neighborhood: plan.neighborhood, limitation, summary, retryable: Boolean(unavailable),
      ...(ranking && { ranking, headline: 'Prazos vencidos há mais tempo entre obras sem conclusão registrada' }) };
  };
}

import { periodContinuation, periodPhrases } from './tomPeriods.js';
import { reportSubject } from './tomLanguage.js';

const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const rank = /\b(ranking|top|mai(?:s|or(?:es)?)|menor(?:es)?|menos|lidera(?:m)?|concentra(?:m)?)\b/;
const statuses = {
  pending: 'pendentes', 'in-progress': 'em andamento', pending_resolution: 'aguardando confirmação',
  resolved: 'resolvidas', open: 'abertas',
};
export const reportInsightCategories = {
  iluminacao: 'Iluminação', buracos: 'Buracos', esgoto: 'Esgoto', limpeza: 'Limpeza',
  poda: 'Poda de Árvore', 'vazamento-de-agua': 'Vazamento de Água', seguranca: 'Segurança', outros: 'Outros',
};
const categoryWords = {
  iluminacao: 'iluminacao(?: publica)?|lampadas?|postes?',
  buracos: 'buracos?',
  esgoto: 'esgotos?',
  limpeza: 'limpeza(?: urbana)?|lixo|entulho',
  poda: 'poda(?: de arvores?)?|arborizacao',
  'vazamento-de-agua': 'vazamentos?(?: de agua)?',
  seguranca: 'seguranca(?: publica)?',
  outros: 'outros',
};
const categoryMatchers = Object.entries(categoryWords).map(([id, words]) =>
  [id, new RegExp(id === 'outros' ? '\\b(?:categoria|de) outros\\b' : `\\b(?:${words})\\b`)]);
const dimensions = ['neighborhood', 'category', 'status', 'rate', 'duration', 'count'];

const categoryList = Object.values(categoryWords).join('|');
const onlyCategory = new RegExp(`^(?:(?:de|do|da|dos|das|sobre|da categoria) )?(?:${categoryList})$`);
const countMarker = /\b(?:quant[oa]s|total|quantidade|numero)\b/;
const countWords = /\b(?:oi|ola|bom|boa|dia|tarde|noite|me|diz|diga|mostra|mostre|voce|vc|sabe|queria|gostaria|quero|saber|pode|dizer|ver|qual|quantas?|quantos?|total|quantidade|numero|de|do|da|em|no|na|ao|a|o|as|os|e|foram|estao|existem|houve|ha|tem|temos|cadastrad[ao]s?|registrad[ao]s?|resolvid[ao]s?|abert[ao]s?|pendentes?|categoria|sobre|cidade|municipio|portal|mapa|pra|por|favor)\b/g;
const reportWords = new RegExp(reportSubject.source, 'g');
const categoryTerms = categoryMatchers.map(([, pattern]) => new RegExp(pattern.source, 'g'));

function statusIn(text) {
  if (/\babert[ao]s?\b|\b(?:sem resolucao|nao (?:foram |estao )?resolvid[ao]s?)\b/.test(text)) return 'open';
  if (/\b(aguardando confirmacao|pendentes? de resolucao)\b/.test(text)) return 'pending_resolution';
  if (/\b(pendentes?|a resolver)\b/.test(text)) return 'pending';
  if (/\bem andamento\b/.test(text)) return 'in-progress';
  if (/\bresolvid[ao]s?\b/.test(text)) return 'resolved';
  return '';
}

function areaIn(text) {
  const match = text.match(/\b(?:no|na|do|da)\s+(bairro\s+)?([\p{L}\d][\p{L}\d '’-]{0,64}?)(?=\s+(?:estao|foram)\b|$)/u);
  const name = match?.[2].trim();
  if (!name || /^(?:(?:(?:cidade|municipio) de )?floresta(?:[ -]pe)?|cidade(?: inteira)?|municipio|mapa|portal|cadastro|trombone cidadao)$/.test(name)) return '';
  return !match[1] && (/^categoria\b/.test(name) || onlyCategory.test(name)) ? '' : name;
}

export function planReportInsight(query) {
  if (query.context) return null;
  const text = normalize(query.question).trim()
    .replace(/^(?:oi[,!]?\s+)?(?:por favor[, ]+)?(?:(?:me (?:diz|diga|mostra|mostre)|(?:voce |vc )?sabe(?: me dizer)?|gostaria de saber|quero saber|pode me (?:dizer|mostrar))\s+)?/, '')
    .replace(/^(?:o (?=total de )|a (?=quantidade de ))/, '')
    .replace(/[, ]+por favor[?!. ]*$/, '').replace(/[?!.]+$/, '').trim();
  const wherePeopleReport = /^onde\b.*\bmais (?:se )?(?:reclama(?:m)?|registra(?:m)? broncas?|relata(?:m)? problemas?)\b/.test(text);
  const commonIssues = /\bproblemas?\b.*\b(?:mais relatad[oa]s?|mais registrad[oa]s?|mais denunciad[oa]s?)\b/.test(text);
  const potholes = /\bburacos?\b/.test(text) && (countMarker.test(text) || /\b(?:por bairro|por situacao|bairros? .*mais)\b/.test(text))
    && !/\b(?:obras?|peticoes|projetos?|ruas?|avenida|travessa|pavimentacao|pavimentadas?|escolas?|noticias?)\b/.test(text);
  if (!reportSubject.test(text) && !potholes && !wherePeopleReport && !commonIssues
      && !(query.topic === 'broncas' && /\b(ranking|por bairro|por categoria|por situacao)\b/.test(text))) return null;
  const categories = categoryMatchers.filter(([, pattern]) => pattern.test(text)).map(([id]) => id);
  const category = categories.length === 1 ? categories[0] : '';
  const status = statusIn(text);
  const rankByNeighborhood = wherePeopleReport || (rank.test(text) && /\bbairros?\b/.test(text)) || /\bpor bairros?\b/.test(text);
  const rankByCategory = commonIssues || (rank.test(text) && /\b(categorias?|tipos?|problemas?)\b/.test(text)) || /\bpor categorias?\b/.test(text);
  const duration = /\b(?:tempo medio|media de (?:tempo|dias|horas)|quanto tempo|quantos dias em media)\b/.test(text)
    && /\b(?:resolv\w*|resolucao|solucion\w*|solucao)\b/.test(text);
  const rate = /\b(taxa|percentual|porcentagem|proporcao)\b.*\b(resolvid[ao]s?|resolucao)\b|\b(taxa|percentual|porcentagem|proporcao) de resolucao\b/.test(text);
  const breakdown = /\bpor (?:situacao|status)\b|\b(?:abert[ao]s?|pendentes?)\b.*\b(?:e|ou|versus) resolvid[ao]s?\b|\bresolvid[ao]s?\b.*\b(?:e|ou|versus) (?:abert[ao]s?|pendentes?)\b/.test(text);
  let undated = text;
  for (const [phrase] of periodPhrases(text)) undated = undated.replace(phrase, '').trim();
  const area = rankByNeighborhood ? '' : areaIn(undated);
  const countText = area && category ? undated.slice(0, undated.lastIndexOf(area)).replace(/\b(?:no|na|do|da)(?: bairro)?\s*$/, '').trim() : undated;
  let countFragment = countText.replace(reportWords, '');
  for (const pattern of categoryTerms) countFragment = countFragment.replace(pattern, '');
  countFragment = countFragment
    .replace(/\b(?:em andamento|aguardando confirmacao|pendentes? de resolucao|a resolver|sem resolucao|nao (?:foram |estao )?resolvid[ao]s?|cidade inteira|floresta(?:[ -]pe)?)\b/g, '')
    .replace(countWords, '')
    .replace(/[\p{Pd}\s.,?!:;]/gu, '');
  const simpleCount = !countFragment && (reportSubject.test(text) || potholes) && (countMarker.test(text) || Boolean(category));
  const dimension = duration ? 'duration' : rate ? 'rate' : breakdown ? 'status' : rankByNeighborhood ? 'neighborhood' : rankByCategory ? 'category' : simpleCount ? 'count' : '';
  if (!dimension) return null;
  const unsupported = /\b(?:em|municipio de|cidade de)\s+(?!(?:quais|que) bairros?\b|floresta\b|andamento\b|abert[oa]\b|toda (?:a )?cidade\b|\d{4}\b)\p{L}+/u.test(undated)
    || /\b(?:estado de|outras cidades|outros municipios|todas as cidades|outro municipio)\b/.test(undated) || categories.length > 1 || (duration && (rankByCategory || rankByNeighborhood || (status && status !== 'resolved')))
    || /\b(?:menos|menor(?:es)?)\b/.test(text)
    || (rankByNeighborhood && /\b(?:no|na|do|da) bairro\b/.test(undated))
    || (/\b(?:rua|avenida|cep)\b/.test(undated));
  return {
    dimension, category, status: duration ? 'resolved' : ['rate', 'status'].includes(dimension) ? '' : status,
    area, unsupported, basis: /\b(?:cadastrad[ao]s?|registrad[ao]s?)\b/.test(text) ? 'cadastro' : '',
  };
}

export function reportInsightContinuation(query, prior) {
  if (query.context || !['todos', 'broncas'].includes(query.topic)) return null;
  const previous = prior?.tool === 'lightingRank'
    ? { ...prior, tool: 'reportInsights', dimension: 'neighborhood', category: 'iluminacao',
      status: Object.keys(statuses).find(key => statuses[key] === prior.status) } : prior;
  if (previous?.tool !== 'reportInsights' || !dimensions.includes(previous.dimension)) return null;
  const text = normalize(query.question).trim().replace(/[?!.]+$/, '').trim();
  const periods = periodPhrases(text);
  const [period] = periods;
  const onlyPeriod = periodContinuation(query.question);
  const withoutPeriod = period ? text.slice(0, period.index) + ' ' + text.slice(period.index + period[0].length) : text;
  const adjusted = previous.category === 'buracos' ? withoutPeriod.replace(/\b(abert|resolvid)os\b/g, '$1as') : withoutPeriod;
  const brief = adjusted.trim().replace(/^(?:(?:e|so|apenas|somente|tambem|agora|quero ver)(?: |$))+/, '')
    .replace(/^qual (?:e )?(?=a taxa de resolucao$)/, '').replace(/^(?:a|o|as|os|das|dos) /, '');
  const clearDates = /^(?:todo o (?:periodo|historico)|sem (?:periodo|filtro de data|filtro de datas))$/.test(brief);
  const subsetCount = /^(?:(?:dessas|delas)[, ]+)?quantas (?:estao |foram )?(?:abertas|pendentes|resolvidas|em andamento|aguardando confirmacao)$/.test(brief);
  const nextStatus = subsetCount || /^(?:broncas )?(?:abertas|pendentes|em andamento|resolvidas|nao resolvidas|aguardando confirmacao)$/.test(brief) ? statusIn(brief) : '';
  const allStatuses = /^(?:todas as situacoes|qualquer situacao)$/.test(brief);
  const nextCategory = onlyCategory.test(brief) ? categoryMatchers.find(([, pattern]) => pattern.test(brief === 'outros' ? 'de outros' : brief))?.[0] : '';
  const allCategories = /^(?:todas as categorias|todos os tipos)$/.test(brief);
  const group = ({
    'por bairro': 'neighborhood', 'por categoria': 'category', 'por tipo': 'category', 'por tipo de problema': 'category',
    'por situacao': 'status', 'por status': 'status', 'taxa de resolucao': 'rate', 'tempo medio': 'duration', 'tempo medio de resolucao': 'duration',
  })[brief];
  const place = !nextCategory && /^(?:no|na|do|da) /.test(brief) ? areaIn(brief) : '';
  const citywide = /^(?:na cidade (?:inteira|toda)|em (?:toda a cidade|floresta))$/.test(brief);
  if (!(onlyPeriod || clearDates || nextStatus || allStatuses || nextCategory || allCategories || typeof group === 'string' || place || citywide)) return null;
  const dimension = (typeof group === 'string' && group) || (subsetCount ? 'count' : place && previous.dimension === 'neighborhood' ? 'category' : previous.dimension);
  if (dimension === 'duration' && (allStatuses || nextStatus && nextStatus !== 'resolved')) return null;
  const status = dimension === 'duration' ? 'resolved' : ['rate', 'status'].includes(dimension) || allStatuses ? '' : nextStatus || (Object.hasOwn(statuses, previous.status) ? previous.status : '');
  return {
    insight: {
      dimension, status,
      category: !(allCategories || group === 'category') ? nextCategory || (Object.hasOwn(reportInsightCategories, previous.category) ? previous.category : '') : '',
      area: dimension === 'neighborhood' || citywide ? '' : place || (typeof previous.area === 'string' && /^[\p{L}\d '’-]{1,65}$/u.test(previous.area) ? previous.area : ''),
      basis: previous.basis === 'cadastro' && (previous.from || previous.to) ? 'cadastro' : '',
    },
    from: query.from || (!(period || clearDates) && previous.from) || '',
    to: query.to || (!(period || clearDates) && previous.to) || '',
  };
}

export const reportInsightStatus = status => statuses[status] || '';

export const isTomCapabilitiesQuestion = query => !query.context
  && /^(?:oi|ola|bom dia|boa tarde|boa noite|ajuda|por onde (?:eu )?comec[oa]|como (?:voce pode (?:me )?ajudar|o tom funciona)|(?:o )?que (?:o tom|voce|eu) (?:pode|posso|consegue) (?:consultar|perguntar|fazer|ver)(?: em floresta| aqui)?)[?!. ]*$/.test(normalize(query.question).trim());

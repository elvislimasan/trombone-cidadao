import { workStatusIn } from './tomLanguage.js';

export const workQuestions = {
  share: 'Qual o percentual de obras',
  sum: 'Qual o investimento total nas obras',
  average: 'Qual o custo médio das obras',
  breakdown: 'Qual o investimento em obras por situação',
  maximum: 'Qual a obra mais cara',
  minimum: 'Qual a obra mais barata',
};

const financial = /\b(?:investimentos?|investid[oa]s?|investiu|valor(?:es)?|custos?|custam?|custou|custaram|somatorio|somam?|dinheiro|verba|orcamento|montante)\b/;
const average = /\b(?:media|medio|em media)\b/;
const grouping = /\b(?:por|conforme a|por cada) (?:situacao|status)\b/;
const comparisons = {
  'acima de': 'gt', 'mais de': 'gt', 'superior a': 'gt', 'maior que': 'gt',
  'abaixo de': 'lt', 'menos de': 'lt', 'inferior a': 'lt', 'menor que': 'lt',
  'pelo menos': 'gte', 'a partir de': 'gte', 'ate': 'lte', 'no maximo': 'lte',
};
const comparison = new RegExp('\\b(' + Object.keys(comparisons).join('|') + ')\\s+(?:r\\$\\s*)?(\\d[\\d.,]*\\d|\\d)(?:\\s+(milhoes|milhao|mil))?(?:\\s+(?:de )?reais)?(?=\\s|[?!]|\\.$|$)', 'g');
const priceLabels = { gt: 'acima de', lt: 'abaixo de', gte: 'a partir de', lte: 'até' };

export function validPrice(price) {
  return typeof price?.op === 'string' && Object.hasOwn(priceLabels, price.op)
    && Number.isSafeInteger(price.cents) && price.cents >= 0;
}

export function priceLabel(price) {
  return priceLabels[price.op] + ' ' + money.format(price.cents / 100);
}

export function workPrice(text) {
  const matches = [...text.matchAll(comparison)];
  if (!matches.length) return null;
  const [match] = matches;
  const [, operator, amount, unit] = match;
  if (/^\s*(?:%|(?:dias?|meses|anos?|semanas?|obras?|por cento|km|metros?)\b)/.test(text.slice(match.index + match[0].length))) return { invalid: true };
  if (!unit && !/r\$|reais/.test(match[0]) && !financial.test(text)) return { invalid: true };
  if (matches.length !== 1 || !/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(amount)) return { invalid: true };
  const multiplier = unit === 'mil' ? 1000 : unit ? 1000000 : 1;
  const cents = Math.round(Number(amount.replaceAll('.', '').replace(',', '.')) * 100) * multiplier;
  const price = { op: comparisons[operator], cents };
  return validPrice(price) ? { price, index: match.index, length: match[0].length } : { invalid: true };
}

export function workMetric(text) {
  if (/\b(?:mais baratas?|menor(?:es)? (?:valor|custo|investimento))\b/.test(text)) return 'minimum';
  if (/\b(?:mais caras?|maior(?:es)? (?:valor|custo|investimento))\b/.test(text)) return 'maximum';
  if (!financial.test(text)) return null;
  if (average.test(text)) return 'average';
  if (grouping.test(text)) return 'breakdown';
  return 'sum';
}

// Keep accents in project names used by the existing title/description search.
export function workKeywords(keywords) {
  return keywords
    .replace(/\bem m[eé]dia\b/giu, '')
    .replace(/\b(?:por|conforme a|por cada) (?:situa[çc][ãa]o|status)\b/giu, '')
    .replace(/\b(?:investimentos?|investid[oa]s?|investiu|custos?|custam?|custou|custaram|somat[oó]rio|soma|somar|reais|dinheiro|verba|or[çc]amento|montante|m[eé]di[oa]|envolvid[oa]s?|nessas?|nesses?|nestas?|nestes?|dessas?|delas|tom|calcule|calcular|some|somam|juntas|toda|inteira|temos|totalizam|ficam|ficou|fica|cadastrados?|informados?|floresta[ -]pe)\b/giu, '');
}

export function invalidWorkScope(text, metric, status) {
  const scope = text.replace(/\b(?:em (?:media|atraso|toda a cidade|obras?|reformas?|construcoes|reais)|(?:em|na cidade de|no municipio de) floresta(?:[ -]pe)?)\b/g, '');
  return /\b(?:em|na cidade de|no municipio de|bairro)\s+\p{L}/u.test(scope)
    || /\b(?:por bairro|por ano|por mes|municipais|prefeitura|federais|estaduais|exceto|menos de|mais de|acima de|abaixo de|porcentagem|percentual)\b/.test(scope)
    || (metric !== 'average' && /\b(?:por obra|cada obra)\b/.test(scope))
    || /\d/.test(scope) || Boolean(workStatusIn(scope))
    || (metric === 'breakdown' && status) || (average.test(text) && grouping.test(text));
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function workValues(labels) {
  let valued = 0;
  let cents = 0;
  const groups = new Map();
  function add(row) {
    const label = Object.hasOwn(labels, row.status) ? labels[row.status] : 'Sem situação identificada';
    if (!groups.has(label)) groups.set(label, { total: 0, valued: 0, cents: 0 });
    const group = groups.get(label);
    group.total++;
    if (row.total_value == null || Number(row.total_value) < 0) return false;
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(row.total_value))) throw new Error('Valor inválido');
    const value = Math.round(Number(row.total_value) * 100);
    if (!Number.isSafeInteger(cents + value)) throw new Error('Valor inválido');
    cents += value;
    valued++;
    group.valued++;
    group.cents += value;
    return true;
  }
  function describe(metric, total, place) {
    const missing = total - valued;
    const coverage = missing ? `A soma inclui ${valued} de ${total} fichas. ${missing} ${missing === 1 ? 'ficha está' : 'fichas estão'} sem valor informado válido.`
      : `A soma inclui ${total} ${total === 1 ? 'ficha' : 'fichas'}.`;
    let summary;
    if (!total) summary = `Nenhuma ficha pública de obra corresponde ao recorte ${place}.`;
    else if (!valued) summary = `O recorte ${place} tem ${total} ${total === 1 ? 'ficha de obra' : 'fichas de obras'} sem valor informado válido.`;
    else if (metric === 'average') summary = `O valor médio por obra ${place} é de ${money.format(cents / valued / 100)}. A média considera ${valued} de ${total} fichas.`;
    else summary = `O ${missing ? 'subtotal' : 'total'} dos valores cadastrados nas fichas públicas de obras ${place} é de ${money.format(cents / 100)}. ${coverage}`;
    const ranking = metric === 'breakdown' ? [...groups].sort((a, b) => b[1].cents - a[1].cents)
      .map(([label, group]) => ({ label: `${label} (${group.valued} de ${group.total})`,
        value: group.valued ? money.format(group.cents / 100) : 'Sem valor' })) : undefined;
    return { summary, ranking, workValues: { metric, total, valued, missing, cents: valued ? cents : null } };
  }
  return { add, describe };
}

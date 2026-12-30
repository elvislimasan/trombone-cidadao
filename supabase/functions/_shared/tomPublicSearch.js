import { publicTitle } from './tomLanguage.js';
import { periodContinuation, periodPhrases } from './tomPeriods.js';

const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const validTerm = value => typeof value === 'string' && /^[\p{L}\d][\p{L}\d '’()-]{1,79}$/u.test(value)
  && !/\d{7}/.test(value);
const validNumber = value => typeof value === 'string' && /^\d{1,6}\/20\d{2}$/.test(value);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const positiveId = id => Number.isSafeInteger(id) && id > 0;
const dateLabel = date => date.slice(0, 10).split('-').reverse().join('/');
const mattersPath = '/camara/64/materias';
const actions = {
  matters: { label: 'Consultar matérias', to: mattersPath },
  news: { label: 'Ver notícias', to: '/noticias' },
  street: { label: 'Mapa de Pavimentação', to: '/mapa-pavimentacao' },
};

export function publicSearchPlan(question, text) {
  if (!/\b(?:noticias?|manchetes?|reportage(?:m|ns)|materias?|propostas?|projetos?|plo|ementas?|camara|rua|avenida|travessa)\b/.test(text)) return null;
  let clean = question.normalize('NFC');
  for (const match of periodPhrases(fold(clean)).reverse()) {
    clean = clean.slice(0, match.index) + ' ' + clean.slice(match.index + match[0].length);
  }
  clean = clean.replace(/[?!. ]+$/, '').replace(/\s+/g, ' ').replace(/ em Floresta(?:[ -]PE)?$/i, '').trim();
  const normalized = fold(clean);
  const nearby = normalized.match(/^(?:(?:quant[oa]s|existem|ha|tem|total de|quantidade de) )?(?:broncas? (?:de|sobre) )?buracos?(?: (?:e|com) obras)?(?: (?:ha|existem|tem))? (?:na|perto da|proximo a|proximos da|nas proximidades da) ((?:rua|avenida|travessa) .+)$/);
  if (nearby) return { source: 'street', term: clean.slice(-nearby[1].length), potholes: true };
  const street = normalized.match(/^(?:(?:o que (?:mudou|aconteceu|houve)|(?:quais (?:as )?)?(?:atividades|novidades|atualizacoes|mudancas)(?: recentes)?) (?:na|perto da|proximo a) )((?:rua|avenida|travessa) .+)$/);
  if (street) return { source: 'street', term: clean.slice(-street[1].length) };
  const number = normalized.match(/\b(?:materia|proposta|projeto de lei|plo)\s+(?:n[º°.]?\s*)?(\d{1,6}\/20\d{2})$/);
  const topic = normalized.match(/\b(?:sobre|a respeito de|que (?:mencionam|citam|tratam de)|referentes a) (.+)$/);
  if (!number && !topic) return null;
  const prefix = normalized.slice(0, (number || topic).index);
  const news = /\b(?:noticias?|manchetes?|reportage(?:m|ns))\b/.test(prefix);
  if (!number && !news && !/\b(?:materias?|projetos? de lei|camara|ementas?|propostas? legislativas?)\b/.test(prefix)) return null;
  const term = number ? number[1] : clean.slice(-topic[1].length).replace(/^[“"]|[”"]$/g, '').trim();
  const source = news ? 'news' : 'matters';
  const unsupported = /\b(?:aprovad[oa]s?|rejeitad[oa]s?|votad[oa]s?|votou|votacao|sancionad[oa]s?|vereador|sessao|ata|em (?!floresta\b)[a-z]+)\b/.test(prefix)
    || /\b(?:ultimos?|meses|dias|semanas|em (?!floresta\b)[a-z]+)\b/.test(fold(term))
    || /\bcamara (?:municipal )?de (?!floresta\b)/.test(prefix);
  return { source, term, unsupported, detail: Boolean(number), bills: !news && /\b(?:projetos? de lei|plo)\b/.test(number ? normalized : prefix) };
}

export function listSelection(question, prior) {
  const text = fold(question).replace(/[?!. ]+$/, '');
  if (prior.source === 'matters' ? /\bnoticia\b/.test(text) : /\b(materia|projeto|apresentou|propos)\b/.test(text)) return null;
  const match = text.match(/^(?:e )?(?:(?:abra|mostre|quero ver|qual (?:e|foi)|detalhes d[oa]|quem (?:apresentou|propos)) )?(?:a |o )?(primeir|segund|terceir|quart|quint)[ao](?: noticia| materia| projeto)?$/);
  const latest = /^(?:e )?(?:qual (?:e|foi) )?a mais recente$/.test(text);
  if (!match && !(latest && prior.source !== 'matters')) return null;
  const index = latest ? 0 : ['primeir','segund','terceir','quart','quint'].indexOf(match[1]);
  return { index, expected: Array.isArray(prior.ids) ? prior.ids[index] : undefined };
}

export function newsSelection(selection, links, ids) {
  if (!selection) return null;
  if (!links.length) return { kind: 'clarify', summary: 'Não há notícias nessa consulta. Tente outro tema ou amplie o período.' };
  const { index, expected } = selection;
  if (!links[index]) return { kind: 'clarify', summary: 'Essa posição não existe na lista de notícias consultada. Escolha outra posição ou altere o período.' };
  if (ids[index] !== expected) return { kind: 'clarify', summary: 'A lista de notícias mudou. Confira os títulos atualizados e escolha novamente.' };
  return { summary: links[index].label, actions: [links[index], actions.news] };
}

export function publicSearchFollowup(query, prior) {
  if (query.context || !['todos', 'guia'].includes(query.topic) || prior?.tool !== 'publicSearch'
      || typeof prior.source !== 'string' || !Object.hasOwn(actions, prior.source)
      || !(validTerm(prior.term) || (prior.source === 'matters' && validNumber(prior.term)))) return null;
  const text = fold(query.question).replace(/[?!. ]+$/, '');
  const plan = { source: prior.source, term: prior.term, bills: prior.bills === true };
  if (prior.source === 'street' && prior.potholes === true) plan.potholes = true;
  if (periodContinuation(query.question)) return plan;
  if (prior.source === 'street') return null;
  const selection = listSelection(query.question, prior);
  if (selection) return { ...plan, selection, detail: true };
  if (/^e (?:nas |as )?(?:noticias|materias|propostas da camara|projetos de lei)$/.test(text) && validTerm(prior.term)) {
    plan.source = text.endsWith('noticias') ? 'news' : 'matters';
    plan.bills = text.endsWith('projetos de lei');
  } else if (prior.source === 'matters' && /^(?:e )?(?:quem (?:apresentou|propos|e o autor)|qual a autoria|quais (?:as )?(?:broncas|ruas) (?:relacionadas|vinculadas)|(?:abra|mostre) a primeira|detalhes da primeira)$/.test(text)) {
    plan.detail = true;
    if (positiveId(prior.selected) && Array.isArray(prior.ids)) {
      plan.selection = { index: prior.ids.slice(0, 4).indexOf(prior.selected), expected: prior.selected };
    } else if (prior.ids?.length === 1) plan.selection = { index: 0, expected: prior.ids[0] };
  } else return null;
  return plan;
}

function matterLabel(row) {
  if (!positiveId(row.id) || !row.data || !validNumber(row.data.number + '/' + row.data.year)) throw Error('Matéria inválida');
  return publicTitle(row.type_data?.abbreviation, 'Matéria') + ' ' + row.data.number + '/' + row.data.year;
}

function excerpt(row, term) {
  const summary = row.data.summary;
  if (typeof summary !== 'string' || !summary.trim()) return 'Sem ementa publicada.';
  const index = fold(summary).indexOf(fold(term));
  const start = index > 100 ? Math.max(0, summary.lastIndexOf(' ', index - 45) + 1) : 0;
  const text = publicTitle(summary.slice(start), 'Sem ementa publicada.');
  return (start ? '…' : '') + text + (summary.length > start + 180 ? '…' : '');
}

async function legislativeSearch(plan, query, request) {
  const call = async (view, filters) => {
    const { data } = await request('rpc/legislative_public', {}, false, { p_city: 64, p_view: view, p_filters: filters });
    if (data?.state !== 'ready') throw Error('Acervo indisponível');
    return data;
  };
  const filters = { search: plan.term, end: query.to || query.today, ...(query.from && { start: query.from }) };
  let data = await call('matters', filters);
  if (plan.bills) {
    const type = data.types?.find(row => row.data?.abbreviation === 'PLO');
    if (!positiveId(type?.id)) throw Error('Tipo indisponível');
    filters.type_id = type.id;
    data = await call('matters', filters);
  }
  if (!Array.isArray(data.matters) || !Number.isSafeInteger(data.total) || data.total < data.matters.length
      || (data.total && !data.matters.length)) throw Error('Consulta incompleta');
  const params = new URLSearchParams({ busca: plan.term, fim: filters.end });
  if (query.from) params.set('inicio', query.from);
  if (filters.type_id) params.set('tipo', filters.type_id);
  const list = { label: 'Ver pesquisa na Câmara', to: mattersPath + '?' + params };
  const limitation = [
    'Pesquisa por trecho da ementa ou número/ano, pela data de apresentação.',
    plan.bills && 'Filtro de projetos de lei ordinária (PLO).',
    data.source?.stale && 'A última coleta da Câmara pode estar desatualizada.',
  ].filter(Boolean).join(' ');
  const rows = data.matters.slice(0, 4);
  const links = rows.map(row => ({ label: matterLabel(row), to: mattersPath + '/' + row.id }));
  const ids = rows.map(row => row.id);
  const index = plan.selection?.index ?? 0;
  if (plan.selection && !ids.length) return { ids, kind: 'clarify', summary: 'Não há matérias nessa consulta. Tente outro tema ou amplie o período.', actions: [list] };
  if (plan.selection && !rows[index]) {
    return { ids, kind: 'clarify', summary: 'Essa posição não está na lista de matérias exibida. Escolha uma das fichas disponíveis.', actions: [list, ...links] };
  }
  if (plan.selection && rows[index].id !== plan.selection.expected) {
    return { ids, kind: 'clarify', summary: 'A lista de matérias mudou. Selecione a ficha desejada.', actions: [list, ...links] };
  }
  if (plan.detail && rows.length && (data.total === 1 || plan.selection)) {
    const detail = await call('matter', { id: rows[index].id });
    if (detail.matter?.id !== rows[index].id || !Array.isArray(detail.related)) throw Error('Ficha incompleta');
    const authors = (detail.matter.authors || []).map(author => publicTitle(author.name, '')).filter(Boolean);
    const related = detail.related.map(record => {
      const path = record.kind === 'street' ? '/mapa-pavimentacao/rua/' : '/bronca/';
      if (!['street', 'report'].includes(record.kind) || !record.href?.startsWith(path)
          || !uuid.test(record.href.slice(path.length))) throw Error('Vínculo inválido');
      return { label: publicTitle(record.title, 'Registro relacionado'), to: record.href };
    });
    return { ids, selected: detail.matter.id, summary: [matterLabel(detail.matter) + ' —', excerpt(detail.matter, plan.term),
      authors.length ? 'Autoria registrada de ' + authors.join(', ') + '.' : 'Autoria indisponível.',
      related.length ? `A equipe do portal revisou ${related.length} ${related.length === 1 ? 'vínculo' : 'vínculos'} com broncas ou ruas.` : 'Sem vínculo público revisado com broncas ou ruas.'].join(' '),
      actions: [links[index], ...related.slice(0, 5)], limitation: limitation + ' O vínculo editorial por si só não comprova a execução do serviço.' };
  }
  const label = plan.bills ? 'projetos de lei ordinária' : 'matérias legislativas';
  const summary = [`Encontrei ${data.total} ${data.total === 1 ? (plan.bills ? 'projeto de lei ordinária' : 'matéria legislativa') : label} para “${plan.term}” em Floresta.`,
    plan.detail && data.total > 1 && 'Há várias correspondências. Diga “abra a primeira” ou escolha uma ficha.',
    ...rows.slice(0, 2).map((row, i) => links[i].label + ' — ' + excerpt(row, plan.term))].filter(Boolean).join(' ');
  return { ids, summary, actions: [list, ...links], limitation, total: data.total };
}

async function newsSearch(plan, query, request) {
  const params = new URLSearchParams({ select: 'id,title,date,news_editorial_sources!inner(city_id)',
    'news_editorial_sources.city_id': 'eq.64', title: 'ilike.*' + plan.term + '*', limit: '5', order: 'date.desc,id.desc' });
  if (query.from) params.set('date', 'gte.' + query.from);
  params.append('date', 'lt.' + new Date(Date.parse(query.to || query.today) + 86400000).toISOString().slice(0, 10));
  const { data, total } = await request('news', params, true);
  if (!Array.isArray(data) || data.length !== Math.min(5, total)) throw Error('Consulta incompleta');
  const links = data.map(row => {
    if (!(positiveId(row.id) || uuid.test(row.id)) || !/^\d{4}-\d{2}-\d{2}/.test(row.date)) throw Error('Notícia inválida');
    return { label: dateLabel(row.date) + ' — ' + publicTitle(row.title, 'Notícia'), to: '/noticias/' + row.id };
  });
  return { summary: `Encontrei ${total} ${total === 1 ? 'notícia' : 'notícias'} com “${plan.term}” no título e fonte vinculada a Floresta.`,
    actions: [...links, actions.news], total, ids: data.map(row => row.id),
    limitation: total > 5 ? 'Exibindo as cinco mais recentes.' : undefined,
    ...newsSelection(plan.selection, links, data.map(row => row.id)) };
}

async function streetPotholes(street, link, request) {
  const { data: focus } = await request('rpc/get_street_focus', {}, false, { p_street_id: street.id });
  if (focus?.street_id !== street.id || String(focus.city_id) !== '64' || typeof focus.preciso !== 'boolean') throw Error('Rua não confirmada');
  const links = [link, actions.street];
  if (focus.lat == null || focus.lng == null) return { kind: 'clarify', actions: links,
    summary: 'O cadastro dessa rua não tem localização suficiente para conferir registros próximos.' };
  async function count(table, ids, filters) {
    if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string' && uuid.test(id))) throw Error('Referências inválidas');
    const unique = [...new Set(ids)];
    if (unique.length > 500) throw Error('Recorte muito grande');
    let total = 0;
    for (let i = 0; i < unique.length; i += 100) {
      const batch = unique.slice(i, i + 100);
      const result = await request(table, { select: 'id', city_id: 'eq.64', id: 'in.(' + batch.join(',') + ')', ...filters, limit: 1 }, true);
      if (!Number.isSafeInteger(result.total) || result.total < 0 || result.total > batch.length) throw Error('Contagem inconsistente');
      total += result.total;
    }
    return total;
  }
  const [reports, works] = await Promise.all([
    count('reports', focus.report_ids, { category_id: 'eq.buracos', is_public: 'eq.true', moderation_status: 'eq.approved', status: 'neq.duplicate' }),
    count('public_works', focus.work_ids, { is_complete: 'eq.true' }),
  ]);
  const surface = { paved: 'pavimentada', partially_paved: 'parcialmente pavimentada', unpaved: 'sem pavimentação' }[street.status];
  const range = focus.preciso ? 'até 40 m do traçado' : 'até 150 m do ponto de referência, o que pode incluir ruas vizinhas';
  return { actions: links, summary: link.label + ' (' + (surface || 'pavimentação não informada') + '). Nas proximidades, o mapa registra '
    + reports + (reports === 1 ? ' bronca pública' : ' broncas públicas') + ' da categoria Buracos e '
    + works + (works === 1 ? ' obra pública.' : ' obras públicas.'),
    limitation: 'Busca por proximidade de ' + range + '. Inclui broncas resolvidas. Os relatos podem repetir o mesmo buraco. A proximidade não confirma que a obra seja nessa rua ou tenha relação com a bronca.' };
}

async function streetSearch(plan, query, request) {
  if (plan.potholes && (query.from || query.to)) return { kind: 'clarify',
    summary: 'A consulta de buracos e obras próximos à rua cobre todos os registros públicos disponíveis. Retire o período para consultar.' };
  const start = query.from || new Date(Date.parse(query.today) - 6 * 86400000).toISOString().slice(0, 10);
  if ((query.to && query.to !== query.today) || start > query.today || Date.parse(query.today) - Date.parse(start) >= 90 * 86400000) {
    return { kind: 'clarify', summary: 'A atividade da rua cobre até 90 dias, terminando hoje. Qual intervalo você quer consultar?' };
  }
  const filters = { select: 'id,name,status', city_id: 'eq.64', order: 'name.asc,id.asc' };
  let { data } = await request('pavement_streets', { ...filters, name: 'ilike.' + plan.term, limit: 5 });
  if (Array.isArray(data) && !data.length) {
    const candidates = await request('pavement_streets', { ...filters, name: 'ilike.' + plan.term.split(' ')[0] + ' *', limit: 1000 }, true);
    if (candidates.data.length !== candidates.total) throw Error('Cadastro de ruas incompleto');
    data = candidates.data.filter(row => fold(row.name) === fold(plan.term)).slice(0, 5);
  }
  if (!Array.isArray(data) || data.some(row => !uuid.test(row.id))) throw Error('Rua inválida');
  const links = data.map(row => ({ label: publicTitle(row.name, 'Ver rua'), to: '/mapa-pavimentacao/rua/' + row.id }));
  if (data.length !== 1) return { kind: 'clarify', actions: [...links, actions.street],
    summary: data.length ? 'Encontrei ruas com o mesmo nome. Escolha a ficha no mapa.' : 'Não encontrei essa rua em Floresta. Confira o nome completo no mapa.' };
  if (plan.potholes) return streetPotholes(data[0], links[0], request);
  const { data: activity } = await request('rpc/street_activity', {}, false, { p_street: data[0].id, p_since: start + 'T00:00:00-03:00' });
  if (!activity?.counts || typeof activity.approximate !== 'boolean' || !Array.isArray(activity.items)) throw Error('Atividade indisponível');
  const names = { report_new: 'Novas broncas', report_resolved: 'Broncas resolvidas', work_update: 'Obras atualizadas', work_schedule: 'Cronogramas alterados', city_alert: 'Alertas da região' };
  const ranking = Object.entries(names).map(([label, name]) => ({ label: name, value: activity.counts[label] ?? 0 }));
  if (ranking.some(row => !Number.isSafeInteger(row.value) || row.value < 0) || ranking.reduce((sum, row) => sum + row.value, 0) !== activity.total) throw Error('Total divergente');
  for (const item of activity.items) {
    if (links.length >= 5) break;
    if (/^\/(?:bronca|obras-publicas|agora)\/[\da-f-]+$/i.test(item.href) && !links.some(link => link.to === item.href)) {
      links.push({ label: publicTitle(item.title, 'Ver registro'), to: item.href });
    }
  }
  const pavement = { paved: 'pavimentada', partially_paved: 'parcialmente pavimentada', unpaved: 'sem pavimentação' }[data[0].status];
  return { summary: `${links[0].label} (${pavement || 'pavimentação sem informação'}). Desde ${dateLabel(start)}, o mapa registra ${activity.total} ${activity.total === 1 ? 'atividade' : 'atividades'} na região.`,
    period: { from: start, to: query.today, basis: 'atividade' }, ranking, actions: links,
    limitation: (activity.approximate ? 'Localização aproximada pelo ponto da rua.' : 'Broncas e obras próximas ao traçado da rua.') + ' Os alertas também podem abranger o bairro ou toda a cidade.' };
}

export async function publicSearchAnswer(plan, query, request) {
  const { source, term, bills } = plan;
  const scope = { tool: 'publicSearch', source, term, bills, from: query.from, to: query.to };
  if (plan.potholes) scope.potholes = true;
  const basis = { matters: 'apresentação', news: 'publicação', street: 'atividade' }[source];
  const base = { kind: 'search', period: { from: query.from, to: query.to, basis }, scope, actions: [actions[source]] };
  if (plan.unsupported || !(validTerm(term) || (source === 'matters' && validNumber(term)))) {
    return { kind: 'clarify', summary: 'Informe um nome de rua, um tema de notícia ou um trecho da ementa de uma matéria de Floresta.' };
  }
  try {
    const search = { matters: legislativeSearch, news: newsSearch, street: streetSearch }[source];
    const { ids, ...result } = await search(plan, query, request);
    if (ids) scope.ids = ids;
    if (result.selected) scope.selected = result.selected;
    return { ...base, ...result };
  } catch {
    return { ...base, retryable: true, summary: 'Não consegui confirmar os dados dessa fonte agora. Tente novamente em instantes.' };
  }
}

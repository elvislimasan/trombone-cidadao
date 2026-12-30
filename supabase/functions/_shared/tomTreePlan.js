import { registeredNeighborhood } from './reportNeighborhoods.js';
import { periodContinuation } from './tomPeriods.js';

const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const treeTopics = new Set(['trees', 'plantings', 'treePlan']);
const planWord = /\b(?:planejad[oa]s?|previst[oa]s?|programad[oa]s?|planejamento)\b/;
const countWord = /\b(?:quant[oa]s?|total|numero|quantidade)\b/;
const dateWords = /\b(?:(?:para|pra|em|de|no ano de) (?:o ano de )?(20\d\d)|(?:neste|este|nesse|esse) ano|(?:para |no |o )?proximo ano|ano (?:que vem|passado))\b/g;
const actions = [{ label: 'Mapa de Arborização', to: '/mapa-arborizacao' }];

export function wantsTreePlan(text) {
  return countWord.test(text) && planWord.test(text) && /\b(?:arvores?|plantios?)\b/.test(text);
}

export function treePlanFollowup(query, prior) {
  if (query.context || !['todos', 'guia'].includes(query.topic) || !treeTopics.has(prior?.tool)) return null;
  const text = fold(query.question).replace(/[?!.]+$/, '').replace(/^e /, '');
  if (prior.tool === 'treePlan' && /^(?:na cidade (?:toda|inteira)|em toda (?:a cidade|floresta)|em floresta|sem (?:o )?filtro de bairro)$/.test(text)) {
    return { ...query, question: 'Quantas árvores planejadas em Floresta?', treePlanMode: prior.mode === 'confirmed' ? 'confirmed' : 'pending',
      inheritedPlanYear: Number.isInteger(prior.year) && prior.year >= 2000 && prior.year <= 2099 ? prior.year : null };
  }
  if (prior.tool === 'treePlan' && /^(?:qual (?:e )?a fonte|de onde vem esse numero|como funciona a contagem)$/.test(text)) {
    return { ...query, treePlanMode: 'criteria' };
  }
  const rest = text.replace(dateWords, '').trim();
  let mode;
  const placeOnly = /^(?:no|na) (?:bairro [\p{L}\d ’'-]{1,60}|centro|dner)$/u.test(rest);
  if (prior.tool === 'treePlan' && (!rest || placeOnly || periodContinuation(query.question))) mode = prior.mode === 'confirmed' ? 'confirmed' : 'pending';
  if (/^(?:quantas? |quantos? |as |os )?(?:estao |foram |ficaram )?(?:previst[oa]s?|planejad[oa]s?|programad[oa]s?)$/.test(rest)) mode = 'pending';
  if (prior.tool === 'treePlan' && /^(?:(?:dessas|delas)[, ]+)?(?:quantas |as )?(?:dessas |delas )?(?:ja )?(?:foram |estao )?(?:plantadas|realizadas|confirmadas)$/.test(rest)) mode = 'confirmed';
  if (!mode) return null;
  const year = Number.isInteger(prior.year) && prior.year >= 2000 && prior.year <= 2099 ? prior.year : null;
  const area = typeof prior.area === 'string' && /^[\p{L}\d ()’'-]{1,80}$/u.test(prior.area) ? prior.area : '';
  return { ...query, treePlanMode: mode, inheritedPlanYear: year, inheritedPlanArea: area };
}

export async function answerTreePlan(query, text, request) {
  if (query.treePlanMode === 'criteria') return { summary: 'A fonte é o inventário municipal. O ano identifica o planejamento original. Os locais ainda previstos têm situação “planejada”. Para conferir os realizados, o Tom procura uma data de plantio registrada nos locais daquele planejamento.', actions };
  const dates = [...text.matchAll(dateWords)];
  const current = Number(query.today.slice(0, 4));
  const year = dates.length ? Number(dates[0][1]) || current + (/proximo|que vem/.test(dates[0][0]) ? 1 : /passado/.test(dates[0][0]) ? -1 : 0) : query.inheritedPlanYear;
  const undated = text.replace(dateWords, '').trim();
  const place = undated.match(/\b(?:no|na) (?:bairro ([\p{L}\d ’'-]{1,60})|(centro|dner))\s*[?!.]*$/u);
  const area = place ? (place[1] || place[2]).trim() : query.inheritedPlanArea;
  const remaining = (place ? undated.slice(0, place.index) : undated).replace(/\b(?:e|qual|o|a|as|os|da|das|de|do|dos|na|no|em|para|floresta|cidade|municipio|quantas?|quantos?|total|numero|quantidade|arvores?|plantios?|estao|sao|foram|ha|tem|previst[oa]s?|planejad[oa]s?|programad[oa]s?|planejamento|dessas|delas|ja|plantadas|realizadas|confirmadas)\b/g, '').replace(/[\s.,?!]/g, '');
  const fromYear = Number(query.from?.slice(0, 4));
  const fullYear = fromYear && query.from === fromYear + '-01-01' && query.to === fromYear + '-12-31';
  const relativeCurrent = dates.length === 1 && /^(?:este|neste|nesse) ano$/.test(dates[0][0]) && query.from === current + '-01-01' && query.to === query.today;
  if (remaining || dates.length > 1 || ((query.from || query.to) && !(fullYear || relativeCurrent)) || (fromYear && year && year !== fromYear)) {
    return { kind: 'clarify', summary: 'O mapa informa o ano previsto para o plantio em Floresta. Qual ano você quer consultar para a cidade inteira?', actions };
  }
  const selected = year || fromYear;
  const confirmed = query.treePlanMode === 'confirmed' || /\b(?:plantadas|realizadas|confirmadas)\b/.test(text);
  const params = { select: 'id', city_id: 'eq.64', planting_year: selected ? 'eq.' + selected : 'not.is.null', limit: '1',
    ...(confirmed ? { planted_at: 'not.is.null' } : { status: 'eq.planejada' }) };
  try {
    let name = '';
    if (area) {
      const { data } = await request('bairros', { select: 'id,name', city_id: 'eq.64', limit: '1000' });
      name = registeredNeighborhood(area, data);
      const matches = data.filter(row => row.name.trim() === name);
      if (matches.length !== 1 || !matches[0].id) return { kind: 'clarify', summary: 'Não consegui identificar esse bairro no cadastro de Floresta. Qual é o nome registrado?', actions };
      params.bairro_id = 'eq.' + matches[0].id;
    }
    const { total } = await request('city_trees', params, true);
    const recorte = (selected ? ' para ' + selected : '') + (name ? ' no bairro ' + name : '');
    const summary = confirmed
      ? `Dos plantios previstos${recorte}, ${total} ${total === 1 ? 'tem' : 'têm'} data de plantio registrada.`
      : `O mapa de Floresta registra ${total} ${total === 1 ? 'local com plantio ainda previsto' : 'locais com plantio ainda previsto'}${recorte}.`;
    return { summary, actions, scope: { tool: 'treePlan', mode: confirmed ? 'confirmed' : 'pending', year: selected || null, area: name },
      limitation: confirmed ? 'O ano se refere ao planejamento original. O plantio pode ter ocorrido em outro ano.' : 'Cada local conta enquanto estiver marcado como planejado no inventário municipal.' };
  } catch {
    return { summary: 'Não consegui confirmar o planejamento no Mapa de Arborização.', actions, retryable: true };
  }
}

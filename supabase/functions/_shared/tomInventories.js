import { periodPhrases, periodContinuation } from './tomPeriods.js';

const inventories = {
  rentals: { table: 'rental_properties', path: '/imoveis-alugados', source: 'Cadastro de imóveis alugados',
    subject: /\b(?:imoveis alugados|predios alugados|imoveis locados)\b/, question: 'Quantos imóveis alugados',
    names: ['imóvel', 'imóveis'], states: { ativos: ['is_active', 'eq.true'], inativos: ['is_active', 'eq.false'] } },
  listings: { table: 'directory', path: '/guia-da-cidade?cidade=64', source: 'Guia da Cidade',
    subject: /\b(?:estabelecimentos|fichas do guia|cadastros do guia)\b/, question: 'Quantos estabelecimentos',
    names: ['ficha aprovada', 'fichas aprovadas'], filters: { status: 'eq.approved' }, states: {} },
  trees: { table: 'city_trees', path: '/mapa-arborizacao', source: 'Mapa de Arborização',
    subject: /\b(?:arvores|exemplares do inventario arboreo)\b/, question: 'Quantas árvores',
    names: ['árvore', 'árvores'], filters: { status: 'in.(saudavel,atencao,risco)' },
    states: { saudaveis: ['status', 'eq.saudavel'], 'em risco': ['status', 'eq.risco'], 'em atencao': ['status', 'eq.atencao'] } },
};

const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function inventoryTool(text) {
  if (!/\b(quant[oa]s|quantidade|numero|total)\b/.test(text) || /\b(plantad[oa]s?|plantios?|mudas?|planejad[oa]s?)\b/.test(text)) return null;
  return Object.keys(inventories).find(key => inventories[key].subject.test(text));
}

export function inventoryFollowup(query, prior) {
  if (query.context || !['guia', 'todos'].includes(query.topic) || !Object.hasOwn(inventories, prior?.tool)) return null;
  const config = inventories[prior.tool];
  const period = periodContinuation(query.question);
  const brief = fold(query.question).replace(/[?!.]+$/, '').replace(/^(?:e |so |apenas |as |os )+/g, '');
  if (/^(?:qual (?:e )?a fonte|de onde (?:vem|veio) (?:esse numero|esse dado|essa informacao)|como (?:foi feita|funciona) a contagem)$/.test(brief)) {
    return { ...query, question: config.question + '?', inventoryCriteria: true };
  }
  const state = Object.hasOwn(config.states, brief) ? brief : '';
  if (!period && !state) return null;
  const selected = state || (Object.hasOwn(config.states, prior.state) ? prior.state : '');
  return { ...query, question: [config.question, selected, period].filter(Boolean).join(' ') + '?',
    from: query.from || (!period && prior.from) || '', to: query.to || (!period && prior.to) || '' };
}

export async function inventoryAnswer(tool, query, text, request) {
  const config = inventories[tool];
  const actions = [{ label: config.source, to: config.path }];
  if (query.inventoryCriteria) {
    const criteria = { trees: 'O inventário conta árvores cadastradas como saudáveis, em atenção ou em risco. A data de cadastro pode ser diferente da data de plantio.',
      rentals: 'Cada imóvel cadastrado conta uma vez. Ativo e inativo indicam a situação atual da ficha. O período se refere à data de cadastro do imóvel.',
      listings: 'Cada ficha aprovada do Guia da Cidade conta uma vez. O período se refere à data em que a ficha foi cadastrada.' };
    return { platformKnowledge: true, summary: criteria[tool], actions };
  }
  let rest = text.replace(config.subject, ' ');
  for (const [phrase] of periodPhrases(text)) rest = rest.replace(phrase, ' ');
  const state = Object.keys(config.states).find(key => new RegExp('\\b' + key + '\\b').test(rest));
  if (state) rest = rest.replace(state, ' ');
  rest = rest.replace(/\b(?:qual|o|a|os|as|e|em|de|do|da|no|na|ha|tem|sao|foram|estao|existem|ao|todo|floresta|cidade|municipio|portal|guia|municipal|inventario|cadastrad[oa]s?|registrad[oa]s?|quantas|quantos|total|numero|quantidade)\b/g, '').replace(/[\s?.,!]/g, '');
  if (rest) return { kind: 'clarify', platformKnowledge: true, summary: 'Posso contar os registros de Floresta por data de cadastro. Quer consultar a cidade inteira nesse período?', actions };
  const params = new URLSearchParams({ select: 'id', city_id: 'eq.64', limit: '1', ...config.filters });
  if (state) params.set(...config.states[state]);
  if (query.from) params.append('created_at', 'gte.' + query.from + 'T00:00:00-03:00');
  if (query.to) params.append('created_at', 'lte.' + query.to + 'T23:59:59.999999-03:00');
  try {
    const { total } = await request(config.table, params, true);
    const period = [query.from && 'desde ' + query.from.split('-').reverse().join('/'), query.to && 'até ' + query.to.split('-').reverse().join('/')].filter(Boolean).join(' ');
    const stateLabel = ({ saudaveis: 'saudável', 'em atencao': 'em atenção', 'em risco': 'em risco', ativos: 'ativo', inativos: 'inativo' })[state];
    const statusText = stateLabel ? ' com situação “' + stateLabel + '”' : '';
    return { platformKnowledge: true, summary: 'O ' + config.source + ' de Floresta registra ' + total + ' ' + config.names[total === 1 ? 0 : 1] + statusText + '.',
      limitation: [period && 'Data de cadastro ' + period + '.',
        tool === 'trees' && 'A contagem inclui árvores existentes no inventário.'].filter(Boolean).join(' '),
      actions, scope: { tool, state: state || '', from: query.from, to: query.to } };
  } catch {
    return { platformKnowledge: true, retryable: true, summary: 'Não consegui confirmar a contagem em ' + config.source + '.', actions };
  }
}

import { publicTitle } from './tomLanguage.js';

const listings = {
  pharmacies: { names: 'farmácias e drogarias', search: 'farmácia', words: ['farmácia', 'farmacia', 'drogaria'], subject: /\b(?:farmacias?|drogarias?)\b/g },
  restaurants: { names: 'restaurantes', search: 'restaurante', words: ['restaurante'], subject: /\brestaurantes?\b/g },
  lodging: { names: 'pousadas e hotéis', search: 'pousada', words: ['pousada', 'hotel', 'hotéis', 'hoteis'], subject: /\b(?:pousadas?|hotel|hoteis)\b/g },
  groceries: { names: 'mercados e supermercados', search: 'mercado', words: ['mercado'], subject: /\b(?:super)?mercados?\b/g },
};
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const action = { label: 'Ver Guia da Cidade', to: '/guia-da-cidade?cidade=64' };
const listWords = /\b(?:quais|liste|lista|mostra|mostre|tem|existe|existem|indicacao|sugestao|endereco[s]?|telefone[s]?|contato[s]?|whatsapp)\b/;
const phoneWords = /\b(?:telefone[s]?|contato[s]?|whatsapp)\b/;

export function directoryListingsIntent(text) {
  if (!listWords.test(text) || /\b(?:quant[ao]s|quantidade|numero de|como (?:uso|acesso|busco)|onde (?:consulto|vejo|procuro|fica))\b/.test(text)) return null;
  return Object.keys(listings).find(key => text.search(listings[key].subject) !== -1) || null;
}

export function directoryListingsFollowup(query, prior) {
  if (query.context || !['todos', 'guia'].includes(query.topic) || prior?.tool !== 'directoryListings'
      || !Object.hasOwn(listings, prior.category)) return null;
  const brief = fold(query.question).trim().replace(/[?!.]+$/, '').replace(/^(?:e )?(?:os |as )?/, '');
  if (!/^(?:telefone[s]?|contato[s]?|whatsapp|endereco[s]?)$/.test(brief)) return null;
  return { ...query, question: brief + ' das ' + listings[prior.category].names + ' cadastradas em Floresta?' };
}

export async function directoryListingsAnswer(category, query, text, request) {
  const { names, words, search, subject } = listings[category];
  const base = { platformKnowledge: true, scope: { tool: 'directoryListings', category }, actions: [action] };
  const remainder = text.replace(subject, '').replace(/\b(?:floresta(?:[ -]pe)?|na cidade|no municipio|guia da cidade)\b/g, '')
    .replace(/\b(?:a|o|as|os|e|de|da|do|das|dos|em|na|no|qual|quais|liste|lista|mostra|mostre|diz|diga|tem|ha|existe|existem|estao|temos|sao|indicacao|sugestao|endereco[s]?|telefone[s]?|contato[s]?|whatsapp|cadastrad[oa]s?|publicad[oa]s?|registrad[oa]s?|me|favor|por|quero|queria|ver|saber|pode|podem|dizer|verificar|foram)\b/g, '').replace(/[\s.,?!—-]/g, '');
  if (remainder || query.from || query.to) return { ...base, kind: 'clarify', coverageGap: 'out_of_scope',
    summary: `Posso listar ${names} cadastrados no Guia de Floresta. Para localizar um estabelecimento específico, use a busca por nome no Guia.` };
  const phonesRequested = phoneWords.test(text);
  const filters = words.map(word => `name.ilike.*${word}*`);
  try {
    const { data: categories } = await request('directory_categories', {
      select: 'id', active: 'eq.true', or: '(' + filters.join(',') + ')', limit: 50,
    });
    const ids = categories.map(row => row.id).filter(id => UUID.test(id)).join(',');
    const or = [...filters, ...(ids ? [`category_id.in.(${ids})`, `category_ids.ov.{${ids}}`] : [])];
    const { data, total } = await request('directory', {
      select: 'id,name,address' + (phonesRequested ? ',phone,phones:guide_metadata->phones' : ''),
      city_id: 'eq.64', status: 'eq.approved', order: 'name.asc,id.asc', limit: 5, or: '(' + or.join(',') + ')',
    }, true);
    const ranking = data.filter(row => UUID.test(row.id)).map(row => {
      const phones = new Map([row.phone, ...(Array.isArray(row.phones) ? row.phones : [])]
        .filter(value => typeof value === 'string' && /^(?:\+?\d[\d ()-]{7,19}\d|\(\d{2}\)\s*\d{4,5}-?\d{4})$/.test(value.trim()))
        .map(value => [value.replace(/\D/g, ''), value.trim()]));
      const value = phonesRequested ? [...phones.values()].slice(0, 2).join(' / ') || 'Telefone não informado'
        : publicTitle(row.address, 'Endereço não informado');
      return { label: publicTitle(row.name, 'Estabelecimento'), href: '/guia-da-cidade/guia/' + row.id, value };
    });
    const totalText = total > ranking.length ? ` Mostro ${ranking.length} aqui. Abra o Guia para ver as demais fichas.` : '';
    return { ...base, ranking,
      actions: [{ ...action, to: action.to + '&busca=' + encodeURIComponent(search) }],
      summary: total ? `O Guia de Floresta tem ${total} ${total === 1 ? 'ficha aprovada' : 'fichas aprovadas'} para ${names}.${totalText}`
        : `Não encontrei fichas aprovadas para ${names} no Guia de Floresta.`,
      ...(phonesRequested && total > 0 && { limitation: 'Os telefones são os divulgados nas fichas do Guia da Cidade.' }),
    };
  } catch {
    return { ...base, retryable: true, summary: 'Não consegui consultar os estabelecimentos no Guia de Floresta agora.' };
  }
}

import { publicTitle } from './tomLanguage.js';
import { periodContinuation, periodPhrases } from './tomPeriods.js';

const source = { label: 'Ver imóveis alugados', to: '/imoveis-alugados' };
const subject = /\b(?:(?:imoveis|imovel|predios?|casas?|salas?) (?:alugad[oa]s?|locad[oa]s?)|(?:alugueis|aluguel|locacao)(?: mensa(?:l|is))?(?: (?:de|do|dos|da|das))? (?:imoveis|imovel|predios?|prefeitura|municipio)|contratos? de (?:aluguel|locacao))\b/;
const price = /\b(?:valor(?:es)?|precos?|cust[oa]s?|custam|quanto|mensal(?:idade|mente)?|mensais)\b/;
const priceWords = new RegExp(price.source, 'g');
const paid = /\b(?:gast\w*|pag\w*|despesas?|empenh\w*|desembols\w*)\b/;
const municipalRent = /\b(?:prefeitura|municipio)(?: de floresta)?\s+(?:gasta|paga|gastou|pagou|desembolsa)(?: por mes| mensalmente)? (?:com|em|de) (?:os? )?(?:alugueis|aluguel|locacao)\b/;
const withinTerm = /\b(?:vigentes?|dentro do prazo|com prazo (?:em aberto|valido)|ainda (?:estao |esta )?no prazo)\b/;
const generalWords = /\b(?:a|as|o|os|e|sao|estao|esta|de|do|da|dos|das|em|na|no|pela|pelo|com|que|qual|quais|sobre|por|favor|conta|fala|diz|diga|me|mostra|mostre|quero|queria|gostaria|saber|ver|lista|listar|relacao|prefeitura|municipio|municipal|cidade|total|somados?|soma|todos|todas|cada|atual|atualmente|ativos?|vigencia|contratos?|constam|cadastro|cadastrados?|registrados?|pode|dizer|somente|apenas|so|agora|hoje|casas|predios|imoveis)\b/g;
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function rentalValueIntent(text) {
  if (!subject.test(text) && !municipalRent.test(text)) return null;
  if (/\b(?:gasta|paga|desembolsa)\b/.test(text) && /\b(?:prefeitura|municipio)\b/.test(text)
      && !/\b(?:pagou|gastou|ja|foi|pagamentos?|pagos?|despesas?|empenhos?)\b/.test(text)) return 'monthlyReference';
  if (paid.test(text)) return 'paid';
  if (!price.test(text) && !withinTerm.test(text)) return null;
  return withinTerm.test(text) ? 'dated' : 'catalog';
}

export function rentalValueFollowup(query, prior) {
  if (query.context || !['todos', 'guia'].includes(query.topic)
      || !['rentalValues', 'rentals', '/imoveis-alugados'].includes(prior?.tool)) return null;
  const brief = query.question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/[?!.]+$/, '').replace(/^(?:e )?(?:(?:so|somente|apenas) )?(?:os |as )?/, '');
  const period = periodContinuation(query.question);
  const expensive = /^(?:qual (?:e )?)?(?:o |a )?(?:aluguel |imovel )?mais car[oa]$/.test(brief);
  const expired = /^(?:contratos )?(?:vencidos|fora do prazo|com prazo vencido)$/.test(brief);
  const total = /^(?:(?:qual (?:e )?)?o )?(?:valor(?:es)?(?: mensal| total)?|total(?: mensal)?|quanto (?:fica|custa))$/.test(brief);
  if (expired || expensive || (total && prior.mode === 'ended')) {
    const mode = expired || prior.mode === 'ended' ? 'ended' : prior.mode === 'dated' ? 'dated' : 'catalog';
    return { ...query, question: 'Qual o valor mensal dos imóveis alugados?', rentalSubset: mode, expensive };
  }
  let question;
  if (total) {
    question = 'Qual o valor mensal dos imóveis alugados' + (prior.mode === 'dated' ? ' dentro do prazo' : '');
  } else if (/^(?:vigentes|(?:que )?(?:ainda )?(?:estao )?(?:dentro do|no) prazo)$/.test(brief)) {
    question = 'Quais os valores dos imóveis alugados dentro do prazo';
  } else if (/^(?:quanto (?:foi|ja foi|ja) (?:pago|gasto)|(?:isso )?(?:ja )?foi pago|(?:valor(?:es)? )?pagos?|gastos)$/.test(brief)) {
    question = 'Quanto foi pago em aluguel de imóveis';
  } else if (prior.tool === 'rentalValues' && period) {
    question = 'Qual o valor dos imóveis alugados ' + period;
  }
  return question ? { ...query, question: question + '?' } : null;
}

export async function rentalValueAnswer(mode, query, text, request) {
  if (query.rentalSubset) mode = query.rentalSubset;
  const actions = [source];
  const base = { platformKnowledge: true, actions, scope: { tool: 'rentalValues', mode } };
  const area = text.replace(/\bfloresta(?:[ -]pe)?\b/g, '');
  const elsewhere = /\b(?:outras cidades|outros municipios|todas as cidades)\b|\b(?:prefeitura|cidade|municipio) de \p{L}+/u.test(area);
  if (elsewhere) return { ...base, kind: 'clarify', summary: 'Os imóveis que posso consultar são os cadastrados para Floresta (PE).' };
  if (mode === 'paid') return { ...base,
    summary: 'O cadastro informa os aluguéis mensais dos contratos. Para verificar os pagamentos efetuados por período, consulte as despesas da Prefeitura de Floresta.',
    actions: [{ label: 'Abrir dados da Prefeitura', to: 'https://floresta.pe.gov.br/dados-abertos/', external: true }, source] };
  const dateFilter = (query.from || query.to) && !(query.from === query.today && query.to === query.today);
  if (dateFilter || periodPhrases(text).some(([phrase]) => phrase !== 'hoje')) return { ...base, kind: 'clarify', coverageGap: 'out_of_scope',
    summary: 'Posso informar os valores mensais das fichas atuais. Para consultar um período anterior, abra os contratos e aditivos na ficha do imóvel.' };
  const catalogText = mode === 'monthlyReference'
    ? area.replace(/\b(?:gasta|paga|desembolsa|por mes|alugueis|aluguel|locacao)\b/g, '') : area;
  const remaining = catalogText.replace(subject, '').replace(priceWords, '').replace(withinTerm, '')
    .replace(generalWords, '').replace(/[\s.,?!—-]/g, '');
  if (remaining) return { ...base, kind: 'clarify', coverageGap: 'out_of_scope',
    summary: 'A consulta de valores cobre o cadastro de toda Floresta. Use a lista de imóveis para localizar uma ficha específica.' };

  try {
    const { data, total } = await request('rental_properties', {
      select: 'id,title,contracts:rental_property_contracts(monthly_value,start_date,expected_end_date,end_date)',
      city_id: 'eq.64', is_active: 'eq.true', 'contracts.is_current': 'eq.true', order: 'id.asc', limit: 1000,
    }, true);
    if (data.length !== total) throw new Error('Cadastro incompleto');
    const values = data.flatMap(({ id, title, contracts }) => {
      if (contracts.length > 1) throw new Error('Mais de um contrato atual por imóvel');
      if (!contracts[0]) return [];
      const { monthly_value, start_date, expected_end_date, end_date } = contracts[0];
      const cents = Math.round(Number(monthly_value) * 100);
      if (typeof id !== 'string' || monthly_value === null || !Number.isSafeInteger(cents) || cents < 0) throw new Error('Ficha inválida');
      const end = end_date || expected_end_date;
      const within = Boolean(start_date && end && start_date <= query.today && end >= query.today);
      return [{ id, title, cents, within, end, ended: Boolean(end && end < query.today) }];
    }).sort((a, b) => b.cents - a.cents);
    const formatTotal = rows => money.format(rows.reduce((sum, row) => sum + row.cents, 0) / 100);
    const valid = values.filter(row => row.within);
    const inPeriod = valid.length
      ? `${valid.length === 1 ? 'Há 1 imóvel' : `Há ${valid.length} imóveis`} com datas dentro do prazo informado, somando ${formatTotal(valid)} por mês.`
      : 'Nenhum imóvel com valor tem datas que confirmem o prazo atual no cadastro.';
    const withoutValue = total - values.length;
    const ended = values.filter(row => row.ended).length;
    const other = values.length - valid.length - ended;
    const missing = [withoutValue && `${withoutValue} sem valor mensal`, ended && `${ended} com prazo registrado já passado`,
      other && `${other} sem datas que confirmem o prazo atual`].filter(Boolean);
    const scopeNote = missing.length ? ' Entre as fichas consultadas há ' + missing.join(', ') + '.' : '';
    const subset = mode === 'dated' ? valid : mode === 'ended' ? values.filter(row => row.ended) : values;
    const expiredText = ended
      ? 'Há ' + ended + (ended === 1 ? ' imóvel com prazo registrado já passado' : ' imóveis com prazo registrado já passado') + ', somando ' + formatTotal(subset) + ' por mês nas fichas. Confira possíveis aditivos antes de concluir que os contratos terminaram.'
      : 'Não encontrei imóveis com valor e prazo registrado já passado.';
    const summary = mode === 'ended' ? expiredText : mode === 'dated' ? inPeriod : values.length
      ? `Em Floresta, ${values.length} ${values.length === 1 ? 'imóvel ativo com aluguel informado soma' : 'imóveis ativos com aluguel informado somam'} ${formatTotal(values)} por mês no cadastro. ${inPeriod}`
      : 'O cadastro de Floresta não tem imóveis ativos com aluguel mensal informado.';
    const highest = query.expensive && subset.length ? subset.filter(row => row.cents === subset[0].cents) : null;
    const shown = (highest || (mode === 'ended' || mode === 'dated' ? subset : valid.length ? valid : values)).slice(0, 5);
    const highlight = highest ? 'O maior aluguel mensal informado nesse grupo é ' + money.format(highest[0].cents / 100) + (highest.length > 1 ? ', em ' + highest.length + ' imóveis. ' : ', de “' + publicTitle(highest[0].title, 'Imóvel alugado') + '”. ') : '';
    if (mode === 'monthlyReference') {
      actions.push({ label: 'Conferir despesas da Prefeitura', to: 'https://floresta.pe.gov.br/dados-abertos/', external: true });
    }
    return { ...base, summary: mode === 'monthlyReference' ? 'Consigo informar os valores cadastrados. Para confirmar os pagamentos, consulte as despesas da Prefeitura. ' + summary : highlight + summary,
      guidance: (!highest && valid.length && mode === 'catalog' && values.length > shown.length ? 'Os valores abaixo são de imóveis com prazo informado dentro do período atual.' : '') || undefined,
      limitation: 'São valores mensais cadastrados. Os pagamentos efetivos constam nas despesas da Prefeitura.' + scopeNote,
      ranking: shown.map(row => ({ label: publicTitle(row.title, 'Imóvel alugado'), href: source.to + '/' + encodeURIComponent(row.id),
        value: money.format(row.cents / 100) + '/mês' + (row.within ? '' : row.ended ? ' · prazo já passado' : ' · prazo atual não confirmado') })),
    };
  } catch {
    return { ...base, retryable: true, summary: 'Não consegui confirmar os aluguéis no cadastro de Floresta agora. Você pode consultar a lista de imóveis.' };
  }
}

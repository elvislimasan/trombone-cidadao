import { describeSessionVotes, sessionVoteSelection } from './tomLegislative.js';

// These destinations mirror the public modules. Only known sources and filters reach PostgREST.
export function platformTool(text) {
  if (/\b(petico(?:es)|peticao|abaixo[ -]assinados?)\b/.test(text) && /\bassinar\b/.test(text) && /\b(conta|login|cadastro|cadastr[oa]|entrar|visitante)\b/.test(text)) return 'sign';
  if (/\b(campanhas?|peticoes|abaixo[ -]assinados?)\b/.test(text) && /\babert[ao]s?\b/.test(text) && /\b(quant[oa]s|total)\b/.test(text) && /\b(plataforma inteira|toda a plataforma|outras cidades|todas as cidades)\b/.test(text)) return 'allPetitions';
  if (/\b(broncas?|postes?|obras?|peticoes|peticao|abaixo[ -]assinados?)\b/.test(text)) return null;
  if (/\b(sessoes|sessao|votou|votaram|votad[oa]s?|votacao|reuniao da camara)\b/.test(text)) return 'sessions';
  if (/\b(materias?|projetos? de lei|propostas? legislativas?)\b/.test(text)) return 'matters';
  if (/\b(vereador(?:a|es|as)?|parlamentares?)\b/.test(text)) return 'members';
  if (/\b(mudas?|viveiros?|adocao de arvore|adotar (?:uma )?arvore|pedido de (?:uma )?(?:arvore|plantio))\b/.test(text)) {
    if (/\b(acompanhar?|acompanho|andamento|protocolo|meus pedidos|meu pedido|status|foi aprovad[oa]|ja fiz o pedido)\b/.test(text)) return 'myTrees';
    return /\b(especies?|disponiveis|estoque|catalogo)\b/.test(text) ? 'species' : 'adopt';
  }
  if (/\b(transporte|onibus|lotacao|lotacoes)\b/.test(text)) return 'transport';
  if (/\b(turismo|turistic[oa]s?|atracoes)\b/.test(text)) return 'tourism';
  if (/\b(guia da cidade|estabelecimentos?|comercio|lojas?|farmacias?|drogarias?)\b/.test(text)) return 'directory';
  if (/\b(pavimentacao|pavimentad[ao]s?|calcamento|asfaltad[ao]s?)\b/.test(text) || /\b(quantas ruas|(?:total|quantidade|numero) de ruas)\b/.test(text)) return 'streets';
  return null;
}

const destinations = {
  sign: ['Escolher abaixo-assinado', '/abaixo-assinados', 'Você pode assinar como visitante. Abra uma campanha que aceite assinaturas, selecione Assinar e preencha o formulário. Se já estiver na sua conta, a plataforma usa os dados cadastrados.'],
  allPetitions: ['Ver campanhas abertas', '/abaixo-assinados', 'Consulte as campanhas abertas na listagem geral da plataforma.'],
  streets: ['Mapa de Pavimentação', '/mapa-pavimentacao', 'Abra o Mapa de Pavimentação de Floresta, procure a rua pelo nome e consulte a situação registrada na ficha.'],
  adopt: ['Solicitar muda', '/adoteumaarvore?cidade=64&aba=solicitar', 'Entre na sua conta em Adote uma Árvore, escolha a modalidade disponível em Floresta e preencha o pedido de muda ou plantio.'],
  species: ['Consultar espécies', '/adoteumaarvore?cidade=64&aba=solicitar', 'No formulário de Adote uma Árvore, a etapa de mudas mostra as espécies e os fornecedores com disponibilidade para seu pedido.'],
  myTrees: ['Meus pedidos', '/adoteumaarvore?cidade=64&aba=minhas', 'Entre com a conta usada na solicitação e abra Meus pedidos para consultar o andamento e as orientações da equipe de arborização.'],
  sessions: ['Sessões da Câmara', '/camara/64/sessoes', 'Abra Sessões da Câmara e selecione a reunião para consultar as matérias, a pauta e a ata quando publicadas.'],
  matters: ['Matérias legislativas', '/camara/64/materias', 'Consulte as matérias da Câmara de Floresta e abra uma proposta para ver sua ficha e a fonte oficial.'],
  members: ['Ver vereadores', '/camara/64/vereadores', 'Abra o diretório de vereadores de Floresta e selecione o período para consultar os nomes e a atuação parlamentar.'],
  transport: ['Ver transportes', '/guia-da-cidade?cidade=64', 'Na categoria Transportes do Guia da Cidade, abra o serviço para conferir o destino, o horário e o contato informados.'],
  tourism: ['Ver pontos turísticos', '/guia-da-cidade?cidade=64', 'Abra Pontos turísticos no Guia da Cidade para consultar os locais cadastrados em Floresta.'],
  directory: ['Buscar no Guia da Cidade', '/guia-da-cidade?cidade=64', 'Pesquise o nome do estabelecimento no Guia da Cidade e abra a ficha para consultar os contatos publicados.'],
};

export async function answerPlatform(tool, query, text, request) {
  const [label, to, summary] = destinations[tool];
  const result = { summary, actions: [{ label, to }] };
  try {
    if (tool === 'allPetitions') {
      const filters = new URLSearchParams({ select: 'id', status: 'eq.open', limit: 1 });
      if (query.from) filters.append('created_at', 'gte.' + query.from + 'T00:00:00-03:00');
      if (query.to) filters.append('created_at', 'lte.' + query.to + 'T23:59:59.999999-03:00');
      const { total } = await request('petitions', filters, true);
      result.summary = `A listagem geral da plataforma tem ${total} campanhas abertas, considerando todas as cidades${query.from || query.to ? ' e o período de cadastro selecionado' : ''}.`;
    }
    if (tool === 'directory' && /farmacia|drogaria/.test(text)) {
      result.actions[0].to += '&busca=' + encodeURIComponent(/drogaria/.test(text) ? 'drogaria' : 'farmácia');
      result.summary = 'Abra a busca de farmácias no Guia de Floresta e selecione o estabelecimento para consultar o telefone publicado na ficha.';
    }
    if (tool === 'streets' && /\b(quantas|quantidade|numero|total)\b/.test(text)) {
      const city = text.match(/\bem (?:um municipio chamado |(?:a )?cidade de )?([a-z][a-z ]+?)[?.!]*$/);
      if (city && !['floresta','floresta pe'].includes(city[1].trim()) && !/^(andamento|todo|toda)\b/.test(city[1])) return { summary: 'A consulta de ruas do Tom cobre Floresta (PE). Não tenho uma contagem confirmada para o município solicitado.', actions: [] };
      // Unknown qualifiers (for example a neighborhood) must never yield a citywide total.
      const surface = text.match(/\b(sem pavimentacao|nao pavimentadas|parcialmente pavimentadas|pavimentadas)\b/);
      const streetStatus = surface && ({ 'sem pavimentacao': 'unpaved', 'nao pavimentadas': 'unpaved', 'parcialmente pavimentadas': 'partially_paved', pavimentadas: 'paved' })[surface[0]];
      const area = query.question.match(/\b(?:no|do) bairro ([\p{L}\d][\p{L}\d '-]{0,55})[?!.]*$/iu);
      const withoutArea = area ? text.slice(0, text.lastIndexOf(area[0].normalize('NFD').replace(/\p{M}/gu,'').toLowerCase())) : text;
      const extra = (surface ? withoutArea.replace(surface[0], '') : withoutArea).replace(/\b(qual|e|o|a|as|de|da|do|no|na|em|ha|tem|sao|estao|existem|quantas|quantidade|numero|total|ruas|vias|cadastradas|registradas|mapeadas|mapa|pavimentacao|cidade|municipio|floresta|ao|todo)\b/g, '').replace(/[\s?!.]/g, '');
      if (extra || query.from || query.to) return { ...result, summary: 'Para esse recorte, consulte as ruas e os filtros no Mapa de Pavimentação de Floresta.' };
      const filters = { select: 'id', city_id: 'eq.64', ...(streetStatus && { status: 'eq.' + streetStatus }), limit: 1 };
      if (area) {
        const { data } = await request('bairros', { select: 'id', city_id: 'eq.64', name: 'ilike.' + area[1].trim(), limit: 2 });
        if (data.length !== 1) return { ...result, summary: 'Não consegui identificar um único bairro com esse nome no mapa de Floresta.' };
        filters.bairro_id = 'eq.' + data[0].id;
      }
      const { total } = await request('pavement_streets', filters, true);
      const caption = { unpaved: 'sem pavimentação', paved: 'pavimentadas', partially_paved: 'parcialmente pavimentadas' };
      return { ...result, streetStatus, summary: `O Mapa de Pavimentação tem ${total} ruas ${caption[streetStatus] || 'cadastradas'}${area ? ' no bairro ' + area[1].trim() : ''} em Floresta.` };
    }
    if (tool === 'species') {
      const { data } = await request('tree_species_availability', { select: 'provider,nursery:tree_nurseries(provider),species:city_tree_species!inner(common_name,city_id)', 'species.city_id': 'eq.64', status: 'eq.disponivel', order: 'species_id.asc,provider.asc', limit: 100 });
      const names = [...new Set(data.filter(row => ['viveiro_municipal','instituto_florestar'].includes(row.provider) || row.nursery?.provider === row.provider).map(row => row.species.common_name).filter(Boolean))];
      if (names.length) result.summary = 'No cadastro de disponibilidade de Floresta encontrei ' + names.slice(0, 6).join(', ') + '. Confira a disponibilidade atual no formulário antes de enviar o pedido.';
    }
    if (tool === 'members' && /\b(quem|quais|nomes|quantos)\b/.test(text)) {
      const { data } = await request('rpc/legislative_public', {}, false, { p_city: 64, p_view: 'directory', p_filters: { start: query.from || query.today, end: query.to || query.today } });
      const members = data.parliamentarians?.filter(row => row.current_mandate === true);
      if (members?.length) result.summary = `O diretório da Câmara de Floresta lista ${members.length} vereadores com mandato atual: ${members.map(row => row.data.parliamentary_name || row.data.name).join(', ')}.`;
    }
    if (tool === 'sessions' && /\b(proxima|seguinte)\b/.test(text)) {
      const end = new Date(Date.parse(query.today) + 365 * 86400000).toISOString().slice(0, 10);
      const filters = { page: 1, start: query.today, end };
      const payload = { p_city: 64, p_view: 'sessions', p_filters: filters };
      let { data } = await request('rpc/legislative_public', {}, false, payload);
      if (data.state !== 'ready' || !Array.isArray(data.sessions)) throw new Error('Agenda indisponível');
      // The public directory returns sessions newest first.
      const pages = Math.ceil(data.total / data.page_size);
      if (pages > 1) {
        filters.page = pages;
        ({ data } = await request('rpc/legislative_public', {}, false, payload));
      }
      const next = data.sessions?.filter(row => row.data?.date >= query.today && !row.data.finished).sort((a,b) => a.data.date.localeCompare(b.data.date))[0];
      if (next) {
        result.summary = `A próxima reunião encontrada na agenda é “${next.data.label}”, em ${next.data.date.split('-').reverse().join('/')}. Abra a ficha para consultar a pauta disponível.`;
        result.actions.unshift({ label: 'Consultar reunião', to: to + '/' + next.id });
      } else result.summary = 'Não encontrei uma próxima reunião agendada no calendário público consultado para os próximos 12 meses. Acompanhe as atualizações em Sessões da Câmara.';
    }
    if (tool === 'sessions' && /\b(ultima|mais recente)\b/.test(text)) {
      const { data } = await request('rpc/legislative_public', {}, false, { p_city: 64, p_view: 'sessions', p_filters: { page: 1, end: query.to || query.today, ...(query.from && { start: query.from }) } });
      const session = data.sessions?.[0];
      if (session?.data?.date && Number.isSafeInteger(session.id)) {
        result.actions.unshift({ label: 'Abrir sessão', to: to + '/' + session.id });
        result.summary = `A sessão mais recente no recorte publicado é “${session.data.label}”, de ${session.data.date.split('-').reverse().join('/')}. Consulte a ficha para ver as matérias e o registro oficial. A inclusão na pauta, sozinha, não confirma o resultado da votação.`;
        const selection = sessionVoteSelection(text);
        if (selection) {
          const detail = await request('rpc/legislative_public', {}, false, { p_city: 64, p_view: 'session', p_filters: { id: session.id } });
          const explanation = describeSessionVotes(detail.data, selection);
          if (!explanation) throw new Error('Resultados da sessão indisponíveis');
          Object.assign(result, explanation);
        }
      }
    }
    if (tool === 'tourism' || tool === 'transport') {
      const name = tool === 'tourism' ? 'Pontos turísticos' : 'Transportes';
      const { data } = await request('directory_categories', { select: 'id', active: 'eq.true', parent_id: 'is.null', name: 'ilike.' + name, limit: 1 });
      const id = data[0]?.id;
      if (id) {
        result.actions[0].to = '/guia-da-cidade/categoria/' + encodeURIComponent(id) + '?cidade=64';
        const destination = tool === 'transport' && text.match(/\bpara (?:a cidade de |o |a )?([a-z][a-z -]*?)(?= e (?:a que|quando|qual)|\s+sai\b|[?!.]|$)/)?.[1]?.trim();
        if (destination) {
          const { data: children } = await request('directory_categories', { select: 'id', parent_id: 'eq.' + id, active: 'eq.true' });
          const ids = [id, ...children.map(row => row.id)].join(',');
          const { data: entries, total } = await request('directory', { select: 'id,name,guide_metadata', city_id: 'eq.64', status: 'eq.approved', or: `(category_id.in.(${ids}),category_ids.ov.{${ids}},legacy_source.eq.transport)`, order: 'id.asc', limit: 1000 }, true);
          if (entries.length !== total) throw new Error('Consulta incompleta');
          const matches = [];
          for (const entry of entries) {
            const meta = entry.guide_metadata || {};
            for (const trip of meta.journeys?.length ? meta.journeys : [meta]) {
              const dest = String(trip.destination || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
              if (dest.split(/[^a-z]+/).join(' ').trim() === destination) matches.push({ entry, trip });
            }
          }
          const city = destination.replace(/\b[a-z]/g, char => char.toUpperCase());
          result.summary = matches.length ? matches.slice(0,4).map(({entry,trip}) => `${entry.name} para ${trip.destination}: ${trip.departure_time ? 'saída às ' + trip.departure_time : 'horário de saída não informado'}.`).join(' ')
            : `Não encontrei um trajeto com destino cadastrado para ${city} no Guia de Floresta. Sem uma partida publicada para esse destino, não consigo confirmar um horário.`;
          if (matches.length) result.actions.unshift({label:'Ver ficha do transporte', to:'/guia-da-cidade/guia/' + matches[0].entry.id});
        }
        if (tool === 'tourism') {
          const { data: entries } = await request('directory', { select: 'name', city_id: 'eq.64', status: 'eq.approved', or: `(category_id.eq.${id},category_ids.cs.{${id}})`, order: 'name.asc', limit: 4 });
          if (entries.length) result.summary = 'Entre os locais cadastrados no Guia de Floresta estão ' + entries.map(row => row.name).join(', ') + '. Abra a categoria para consultar as fichas.';
        }
      }
    }
    return result;
  } catch {
    return { ...result, retryable: true, limitation: 'A consulta aos registros está temporariamente indisponível. Você pode conferir diretamente na ferramenta.' };
  }
}

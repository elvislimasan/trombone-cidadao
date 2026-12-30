import { periodPhrases } from './tomPeriods.js';
import { newsSelection } from './tomPublicSearch.js';

// Each entry describes a destination a citizen can actually open.
const catalog = [
  [/arvores? da comunidade|arvore comunitaria|arvores dos moradores|registrar minha arvore/, '/arvores-da-comunidade', 'Árvores da Comunidade', 'Consulte árvores compartilhadas pelos moradores. Na ficha de cada árvore você encontra os cuidados publicados.'],
  [/arborizacao|inventario de arvores|inventario arboreo|mapa de arvores|arvores? planejadas?/, '/mapa-arborizacao', 'Mapa de Arborização', 'Consulte as árvores do inventário municipal no mapa e abra uma ficha para ver a espécie e a situação registrada.'],
  [/imoveis? alugad|imovel alugad|alugueis da prefeitura|predios alugados pela prefeitura/, '/imoveis-alugados', 'Imóveis alugados', 'Abra a lista de imóveis alugados pela prefeitura e selecione um imóvel para consultar sua ficha.'],
  [/radar da cidade|alertas da cidade|avisos da cidade|acontecimentos locais|acontecendo na cidade/, '/agora', 'Radar da cidade', 'Consulte os acontecimentos e alertas publicados para a cidade.'],
  [/estatisticas|indicadores da cidade|numeros da cidade|indicadores municipais/, '/estatisticas', 'Estatísticas', 'Consulte os indicadores publicados e confira o período e os filtros do painel.'],
  [/noticias|jornal da cidade|noticiario local|reportagens da cidade/, '/noticias', 'Notícias', 'Escolha uma notícia para ler a publicação completa.'],
  [/minhas patrulhas|historico de patrulhas|patrulhas que fiz|meus percursos de patrulha/, '/minhas-patrulhas', 'Minhas patrulhas', 'Entre na sua conta para acompanhar suas patrulhas.'],
  [/patrulha/, '/mapa/patrulha', 'Patrulha', 'Abra a patrulha no mapa para acompanhar seu percurso e registrar observações.'],
  [/rota do dia|percurso de hoje|trajeto do dia/, '/rota-do-dia', 'Rota do dia', 'Consulte o percurso e os pontos apresentados na rota do dia.'],
  [/missoes|missao/, '/missoes', 'Missões', 'Abra uma missão para consultar seu objetivo e as condições de participação.'],
  [/sensoriamento/, '/sensoriamento', 'Sensoriamento', 'Abra a área de sensoriamento para consultar os recursos disponíveis no dispositivo.'],
  [/^(?:como funciona (?:o )?)?conferir[?!. ]*$|conferencia de registros/, '/conferir', 'Conferir', 'Consulte os registros disponíveis para conferência.'],
  [/colecao|colecionaveis|itens da minha colecao/, '/colecao', 'Coleção', 'Veja os itens da coleção vinculada à sua conta.'],
  [/minhas peticoes|meus abaixo.assinados|campanhas que criei/, '/minhas-peticoes', 'Minhas petições', 'Entre na sua conta para consultar suas campanhas.'],
  [/obras favoritas|obras salvas|obras que favoritei/, '/obras-favoritas', 'Obras favoritas', 'Acesse as obras que você marcou como favoritas.'],
  [/favoritos|favoritas/, '/favoritos', 'Favoritos', 'Entre na sua conta para abrir seus favoritos.'],
  [/itens salvos|publicacoes salvas|conteudos que salvei/, '/salvos-outros', 'Itens salvos', 'Consulte o conteúdo que você salvou.'],
  [/notificacoes|avisos da minha conta|alertas do meu perfil/, '/settings/notifications', 'Notificações', 'Consulte as opções de notificação da sua conta.'],
  [/preferencias/, '/perfil/preferencias', 'Preferências', 'Ajuste as preferências do seu perfil.'],
  [/quem sigo|perfis que acompanho|seguindo/, '/seguindo', 'Seguindo', 'Abra a lista de perfis que você acompanha.'],
  [/alterar senha|trocar senha/, '/alterar-senha', 'Alterar senha', 'Entre na conta para alterar sua senha.'],
  [/recuperar senha|recuperacao de senha|redefinir minha senha|esqueci.*senha/, '/recuperar-senha', 'Recuperar senha', 'Inicie a recuperação pelo endereço de e-mail da conta.'],
  [/excluir conta|apagar minha conta/, '/excluir-conta', 'Excluir conta', 'Abra a página para revisar as condições e confirmar pessoalmente a exclusão.'],
  [/configuracoes/, '/configuracoes', 'Configurações', 'Consulte as configurações disponíveis para sua conta.'],
  [/meu perfil|perfil publico/, '/perfil', 'Perfil', 'Entre na sua conta para consultar seu perfil.'],
  [/painel do usuario|broncas que registrei|minhas broncas/, '/painel-usuario', 'Painel do usuário', 'Acompanhe sua participação pelo painel da conta.'],
  [/criar conta|me cadastrar/, '/cadastro', 'Cadastro', 'Abra o cadastro e preencha os dados solicitados para criar sua conta.'],
  [/embaixador/, '/seja-embaixador', 'Programa de embaixadores', 'Consulte as condições para participar do programa de embaixadores.'],
  [/operacao pipa|pipeiros?|carro.pipa/, '/operacao-pipa/login', 'Operação Pipa', 'A Operação Pipa possui acesso próprio para os participantes cadastrados.'],
  [/eletricistas?/, '/prefeitura/eletricista', 'Painel do eletricista', 'Eletricistas autorizados acompanham as ordens de serviço atribuídas pelo painel municipal.'],
  [/executor|ordens? de servico/, '/prefeitura/executor', 'Painel do executor', 'A equipe autorizada consulta suas atividades e ordens de serviço no painel do executor.'],
  [/gestao territorial/, '/prefeitura/gestao-territorial', 'Gestão territorial', 'O painel reúne os módulos territoriais disponíveis para a equipe municipal autorizada.'],
  [/painel da prefeitura|secretarias|equipe municipal|demandas municipais/, '/prefeitura/visao-geral', 'Painel da prefeitura', 'A equipe municipal consulta demandas, secretarias e atendimentos conforme as permissões da conta.'],
  [/administracao|administrador|moderacao|auditoria|painel administrativo|gestao editorial/, '/admin', 'Administração', 'A equipe autorizada acessa os módulos de gestão e moderação conforme as permissões da conta.'],
  [/demandas legislativas|demandas da camara/, '/camara/64/demandas', 'Demandas legislativas', 'Consulte as demandas registradas no painel legislativo de Floresta.'],
  [/baixar.*aplicativo|instalar.*(?:app|aplicativo)/, '/app', 'Aplicativo', 'Consulte as opções para acessar o Trombone Cidadão pelo celular.'],
  [/contato|suporte|falar com a equipe/, '/contato', 'Contato', 'Use o formulário para enviar uma mensagem à equipe do Trombone Cidadão.'],
  [/termos de uso/, '/termos-de-uso', 'Termos de uso', 'Consulte as regras de uso da plataforma.'],
  [/sobre a plataforma|sobre o trombone/, '/sobre', 'Sobre o Trombone Cidadão', 'Conheça a proposta do Trombone Cidadão.'],
  [/feed/, '/feed', 'Feed', 'Acompanhe as publicações no feed da plataforma.'],
  [/explorar|ferramentas da plataforma/, '/explorar', 'Explorar', 'Navegue pelos recursos da plataforma e abra a ferramenta desejada.'],
  [/busca geral|pesquisa geral/, '/buscar', 'Busca', 'Digite um termo na busca para localizar conteúdo da plataforma.'],
];

const management = [
  [/audiencia/, '/admin/audiencia', 'Audiência'], [/auditoria/, '/admin/auditorias', 'Auditorias'],
  [/metas?/, '/admin/metas', 'Metas'], [/campanha/, '/admin/campanhas', 'Campanhas'],
  [/assistente/, '/admin/assistente', 'Assistente'], [/usuarios?/, '/admin/usuarios', 'Usuários'],
  [/permissoes/, '/admin/permissoes', 'Permissões'], [/prefeituras?/, '/admin/prefeituras', 'Prefeituras'],
  [/canal|canais/, '/admin/canais-do-orgao', 'Canais do órgão'], [/servicos?/, '/admin/servicos', 'Serviços'],
  [/editorial/, '/admin/editorial', 'Editorial'], [/noticias?/, '/admin/noticias', 'Notícias'],
  [/imoveis/, '/admin/imoveis-alugados', 'Imóveis alugados'], [/obras?/, '/admin/obras', 'Obras'],
  [/arborizacao/, '/admin/arborizacao', 'Arborização'], [/pavimentacao/, '/admin/pavimentacao', 'Pavimentação'],
  [/vereadores?/, '/admin/vereadores', 'Vereadores'], [/legislativ/, '/admin/legislativo', 'Legislativo'],
  [/identidade/, '/admin/identidade-da-cidade', 'Identidade da cidade'], [/categorias?/, '/admin/categorias', 'Categorias'],
  [/broncas?/, '/admin/broncas', 'Broncas'], [/peticoes/, '/admin/petitions', 'Petições'],
  [/assinaturas?/, '/admin/assinaturas', 'Assinaturas'], [/lixeira/, '/admin/lixeira', 'Lixeira'],
  [/embaixadores?/, '/admin/embaixadores', 'Embaixadores'], [/configuracoes/, '/admin/configuracoes', 'Configurações'],
];
const municipal = [
  [/viveiros?/, '/prefeitura/adote-uma-arvore/viveiros', 'Viveiros'],
  [/pedidos? de muda|solicitacoes? de (?:plantio|mudas?)/, '/prefeitura/adote-uma-arvore/solicitacoes', 'Solicitações de arborização'],
  [/iluminacao/, '/prefeitura/iluminacao', 'Iluminação'], [/secretarias?/, '/prefeitura/secretarias', 'Secretarias'],
  [/equipe/, '/prefeitura/equipe', 'Equipe municipal'], [/demandas?/, '/prefeitura/demandas', 'Demandas municipais'],
  [/broncas?/, '/prefeitura/broncas', 'Broncas do município'], [/mapa/, '/prefeitura/mapa', 'Mapa municipal'],
  [/acesso/, '/prefeitura/acesso', 'Acesso municipal'], [/configuracoes/, '/prefeitura/configuracoes', 'Configurações municipais'],
];

export function knownKnowledgeTool(tool) {
  return ['plantings', 'latestNews'].includes(tool) || [...catalog, ...management, ...municipal].some(entry => entry[1] === tool);
}

const personal = new Set(['/minhas-patrulhas', '/minhas-peticoes', '/favoritos', '/obras-favoritas', '/salvos-outros', '/perfil',
  '/perfil/preferencias', '/settings/notifications', '/alterar-senha', '/excluir-conta', '/painel-usuario']);
const accessQuestion = /\b(?:precis[oa] (?:de (?:uma )?conta|(?:fazer )?login|entrar|me cadastrar)|quem (?:tem acesso|pode acessar)|exige (?:conta|login))\b/;
const topicGuides = [
  [/\b(broncas|iluminacao|bairro)\b/, 'Broncas e iluminação', ['Quais bairros têm mais broncas?', 'Quantos postes estão apagados?', 'Como acompanhar uma bronca?']],
  [/\b(obras|imoveis|patrimonio|alugueis)\b/, 'Obras e imóveis', ['Quais obras estão em andamento?', 'Quanto custam os aluguéis da prefeitura?', 'Como favoritar uma obra?']],
  [/\b(arvores|arborizacao|mudas)\b/, 'Árvores e mudas', ['Quantas árvores foram plantadas neste ano?', 'Quantas árvores estão previstas para o próximo ano?', 'Quais espécies de mudas estão disponíveis?']],
  [/\b(camara|legislativo|vereadores)\b/, 'Câmara', ['O que foi votado na última sessão da Câmara?', 'Quem são os vereadores?', 'Onde encontro um projeto de lei?']],
  [/\b(guia|transporte|turismo|noticias|farmacias)\b/, 'Guia da Cidade e notícias', ['Quais farmácias estão cadastradas em Floresta?', 'Quais são os pontos turísticos?', 'Quais as últimas notícias?']],
  [/\b(conta|participacao|patrulhas|peticoes|uso|aplicativo|app)\b/, 'Conta e participação', ['Como editar minha bronca?', 'Como assinar um abaixo-assinado?', 'Como recupero minha senha?']],
  [/\b(prefeitura|gestao|equipe)\b/, 'Gestão municipal', ['Onde fica o painel da prefeitura?', 'Onde vejo as ordens de serviço?', 'Como funciona a Operação Pipa?']],
];

export function topicGuide(text) {
  if (!/^(?:(?:o )?que (?:posso perguntar|posso consultar|voce sabe|o tom sabe)|me (?:de|mostre) exemplos de perguntas) sobre\b/.test(text)) return null;
  const guide = topicGuides.find(([pattern]) => pattern.test(text));
  return guide && { kind: 'guide', capabilities: true, knowledgeVersion: 2, platformKnowledge: true,
    summary: 'Algumas perguntas sobre ' + guide[1] + ' para começar.', suggestions: guide[2] };
}
const restrictedTool = tool => typeof tool === 'string' && /^\/(?:admin|prefeitura)(?:\/|$)/.test(tool);

export function knowledgeFollowup(query, prior) {
  if (query.context || !['todos', 'guia'].includes(query.topic) || !knownKnowledgeTool(prior?.tool)) return null;
  const text = query.question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  if (accessQuestion.test(text) && (personal.has(prior.tool) || restrictedTool(prior.tool))
      && /^(?:e )?(?:para isso )?(?:preciso (?:entrar|me cadastrar|de (?:uma )?conta|(?:fazer )?login)|quem pode acessar|quem tem acesso|exige (?:conta|login))[?!. ]*$/.test(text)) return prior.tool;
  if (prior.tool === 'plantings' && /^(?:e )?(?:isso |a contagem )?(?:inclui|conta|considera) (?:as |os )?(?:mudas(?: entregues)?|pedidos de mudas?|arvores planejadas)[?!. ]*$/.test(text)) return 'plantingCriteria';
  return /^(?:e )?(?:como (?:eu )?(?:acesso|entro|uso|abro)|onde (?:fica|encontro|acesso)|como funciona)(?: isso| essa ferramenta| esse painel)?[?!. ]*$/.test(text) ? prior.tool : null;
}

export function knowledgeTool(text) {
  if (/\bnoticias?\b/.test(text) && /\b(?:ultimas?|recentes?|manchetes?)\b/.test(text)) return 'latestNews';
  const managed = /\b(admin|administrador|administrativo|administracao|gerenciar|gestao editorial)\b/.test(text);
  const staff = /\b(painel municipal|painel da prefeitura|equipe municipal|gestao municipal|da secretaria)\b/.test(text);
  const restricted = (staff ? municipal : managed ? management : []).find(([pattern]) => pattern.test(text));
  if (restricted) return restricted[1];
  if (/\b(arvores?|mudas?|plantios?)\b/.test(text) && /\b(plantad[ao]s?|plantou|plantaram|plantios?)\b/.test(text)
      && /\b(quant[oa]s?|numero|total|quantidade)\b/.test(text)) return 'plantings';
  return catalog.find(([pattern]) => pattern.test(text))?.[1];
}

export async function knowledgeAnswer(tool, query, text, request) {
  if (tool === 'latestNews') {
    const actions = [{ label: 'Abrir seção de notícias', to: '/noticias' }];
    let subject = text;
    for (const [phrase] of periodPhrases(text)) subject = subject.replace(phrase, '');
    const extra = subject.replace(/\b(?:de|em) floresta(?: pe)?\b/g, '').replace(/\b(?:me|mostre|ver|quero|ler|quais|qual|sao|e|tem|ha|as|a|o|os|foram|noticias?|mais|recentes?|ultimas?|manchetes?|publicadas?|da|do|no|na|plataforma|portal|trombone|cidadao)\b/g, '').replace(/[\s.,?!]/g, '');
    if (extra) return { platformKnowledge: true, summary: 'Posso consultar as notícias com fonte vinculada a Floresta. Quer ver as mais recentes?', actions };
    const params = new URLSearchParams({ select: 'id,title,date,news_editorial_sources!inner(city_id)', 'news_editorial_sources.city_id': 'eq.64', order: 'date.desc,id.desc', limit: '3', date: 'not.is.null' });
    if (query.from) params.append('date', 'gte.' + query.from);
    if (query.to) params.append('date', 'lt.' + new Date(Date.parse(query.to) + 86400000).toISOString().slice(0, 10));
    try {
      const { data } = await request('news', params);
      const links = data.map(row => ({ label: String(row.title).slice(0, 180), to: '/noticias/' + encodeURIComponent(row.id) }));
      const ids = data.map(row => row.id);
      return { platformKnowledge: true, summary: links.length ? 'Publicações mais recentes com fonte vinculada a Floresta.' : 'Nenhuma notícia com fonte vinculada a Floresta no período consultado.',
        scope: { tool, ids, from: query.from, to: query.to },
        actions: [...links, ...actions], ...newsSelection(query.selection, links, ids) };
    } catch {
      return { platformKnowledge: true, retryable: true, summary: 'Não consegui consultar as notícias agora.', actions };
    }
  }
  if (tool === 'plantingCriteria') return { platformKnowledge: true,
    summary: 'Cada árvore entra pela data de plantio registrada no inventário municipal. A entrega de uma muda ou a aprovação de um pedido, por si só, não confirma o plantio.',
    actions: [{ label: 'Mapa de Arborização', to: '/mapa-arborizacao' }] };
  if (tool !== 'plantings') {
    const [, to, label, description] = [...catalog, ...management, ...municipal].find(entry => entry[1] === tool);
    if (accessQuestion.test(text) && (restrictedTool(to) || personal.has(to))) return {
      platformKnowledge: true, summary: restrictedTool(to) ? 'Para acessar ' + label + ', entre com uma conta autorizada para esse painel. As funções dependem das permissões da equipe.'
        : 'Sim. Entre com a sua conta para acessar ' + label + ' e consultar seus próprios dados.',
      actions: [{ label, to }],
    };
    const summary = description || `A área de ${label.toLocaleLowerCase('pt-BR')} fica no painel ${to.startsWith('/admin') ? 'administrativo' : 'municipal'}. Entre com uma conta autorizada para consultar os registros e as ações disponíveis.`;
    return { summary, actions: [{ label, to }], platformKnowledge: true };
  }
  const actions = [{ label: 'Mapa de Arborização', to: '/mapa-arborizacao' }];
  let remainder = text;
  for (const [phrase] of periodPhrases(text)) remainder = remainder.replace(phrase, '');
  remainder = remainder.replace(/\b(qual|foi|e|o|a|de|da|do|no|na|em|as|os|ao|todo|total|quantidade|numero|quantas?|quantos?|arvores?|plantios?|plantad[ao]s?|foram|houve|tem|floresta|cidade|municipio|registrad[ao]s?)\b/g, '').replace(/[\s?.!,]/g, '');
  if (remainder) return { platformKnowledge: true, summary: 'Consigo contar os plantios registrados no inventário municipal de Floresta por período. Qual período você quer consultar para a cidade inteira?', actions };
  const params = new URLSearchParams({ select: 'id', city_id: 'eq.64', status: 'neq.planejada', planted_at: 'not.is.null', limit: '1' });
  if (query.from) params.append('planted_at', 'gte.' + query.from);
  if (query.to) params.append('planted_at', 'lte.' + query.to);
  const date = value => value.split('-').reverse().join('/');
  const when = [query.from && 'de ' + date(query.from), query.to && 'até ' + date(query.to)].filter(Boolean).join(' ');
  try {
    const { total } = await request('city_trees', params, true);
    return { platformKnowledge: true, summary: `O inventário municipal de Floresta registra ${total} ${total === 1 ? 'árvore plantada' : 'árvores plantadas'}${when ? ' ' + when : ' com data de plantio informada'}.`,
      limitation: 'A contagem usa a data de plantio registrada. Pedidos de muda e plantios apenas planejados ficam fora.', actions };
  } catch {
    return { platformKnowledge: true, retryable: true, summary: 'Não consegui confirmar a contagem no inventário municipal de Floresta.', actions };
  }
}

// Only fixed labels reach the review queue. Never copy a prior term, ID or location.
const prompts = {
  obras: ['obras', 'Você quer a quantidade de obras, a lista ou a soma dos valores cadastrados?', 'Diga “quantas são”, “quais são elas” ou “o valor total”.'],
  lighting: ['iluminacao', 'Você quer consultar outro bairro ou ver a cidade inteira?', 'Diga “no Centro” ou “na cidade toda”. Conto postes identificados separadamente das broncas sem poste vinculado.'],
  broncas: ['broncas', 'Quer mudar a situação das broncas ou o bairro?', 'Diga “só as abertas”, “as resolvidas” ou “no Centro”.'],
  peticoes: ['peticoes', 'Você quer ver outra situação das campanhas ou saber como assinar?', 'Diga “as abertas”, “as encerradas” ou “como assinar”.'],
  rentalValues: ['alugueis', 'Você quer conferir o prazo dos aluguéis ou os pagamentos da Prefeitura?', 'Diga “só os vigentes”, “os vencidos” ou “quanto foi pago”.'],
  treePlan: ['arborizacao', 'Quer os locais ainda previstos ou os plantios já registrados naquele planejamento?', 'Diga “as planejadas” ou “as já plantadas”.'],
  reportInsights: ['indicadores de broncas', 'Qual recorte das broncas você quer conferir?', 'Diga “por bairro”, “por categoria” ou “por situação”.'],
  matters: ['legislativo', 'Você quer outra matéria ou conferir a autoria de uma proposta?', 'Indique o número e o ano da matéria ou diga “abra a primeira” se houver uma lista.'],
  news: ['noticias', 'Qual notícia você quer encontrar?', 'Informe o assunto e o período, por exemplo, “Notícias sobre educação em 2025”.'],
  todos: ['geral', 'Que parte da resposta devo rever?', 'Inclua o assunto e o que você precisa conferir, como o valor, o período ou o bairro.'],
};

const sources = {
  obras: ['Conferir fichas das obras', '/obras-publicas'],
  lighting: ['Conferir no mapa', '/mapa'],
  broncas: ['Conferir no mapa', '/mapa'],
  reportInsights: ['Conferir no mapa', '/mapa'],
  rentalValues: ['Conferir imóveis e contratos', '/imoveis-alugados'],
  treePlan: ['Conferir no mapa de arborização', '/mapa-arborizacao'],
  matters: ['Consultar matérias', '/camara/64/materias'],
  news: ['Consultar notícias', '/noticias'],
  peticoes: ['Conferir campanhas', '/abaixo-assinados'],
};

export function reviewPrompt(query, prior, previous) {
  if (query.context) return null;
  const text = query.question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[?!. ,]+$/, '');
  const mismatch = /^(?:(?:nao|tom)[, ]+)?(?:nao (?:foi|era|e) (?:bem )?isso(?: que (?:eu )?(?:perguntei|queria|pedi))?|voce nao (?:me )?entendeu|nao respondeu(?: a minha pergunta)?)$/.test(text);
  const disputed = /^(?:(?:isso|esse valor|esse numero|essa resposta|o valor|o numero) )?(?:(?:esta|ta|parece) )?(?:errad[oa]|incorret[oa]|nao confere|nao bate)$/.test(text);
  if (!mismatch && !disputed) return null;
  const source = prior?.tool === 'publicSearch' ? (['news','matters'].includes(prior.source) ? prior.source : 'todos')
    : prior?.tool === 'latestNews' ? 'news' : prior?.tool === 'workComparison' ? 'obras' : prior?.tool;
  const key = previous?.topic || (typeof source === 'string' && Object.hasOwn(prompts, source) ? source : 'todos');
  const topic = ['obras','broncas','peticoes'].includes(key) ? key : ['lighting','reportInsights'].includes(key) ? 'broncas' : 'todos';
  const compatible = query.topic === 'todos' || query.topic === topic || (topic === 'todos' && query.topic === 'guia');
  const subject = compatible ? key : 'todos';
  const [label, prompt, guidance] = prompts[subject];
  const link = sources[subject];
  const sum = disputed && subject === 'obras' && previous?.metric === 'sum';
  return {
    summary: sum ? 'A soma usa os valores cadastrados nas fichas das obras. Você quer revisar a lista, o período ou conferir os pagamentos?' : (disputed ? 'Vamos conferir. ' : '') + prompt,
    guidance: sum ? 'Diga “quais são elas”, indique outro ano ou pergunte “isso já foi pago?”.' : guidance,
    actions: link ? [{ label: link[0], to: link[1] }] : [],
    review: { topic: compatible ? topic : query.topic, sample: 'revisao ' + (disputed ? 'dado contestado ' : 'intencao ') + label },
  };
}

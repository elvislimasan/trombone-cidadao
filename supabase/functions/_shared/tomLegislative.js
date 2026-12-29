const integer = value => Number.isSafeInteger(value) && value > 0;
const plainText = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const normalized = value => plainText(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const approved = value => /^(?:aprovad[oa]s?|aprovacao)\b/.test(normalized(value));
const rejected = value => /^(?:rejeitad[oa]s?|reprovad[oa]s?|rejeicao)\b/.test(normalized(value));

// Details checked against the original PDFs. Keep them tied to the source revision.
const reviewedProjects = {
  7757: {
    revision: '604621236a9001f40ed727b0c7563f665b2cfb618d491e6f1d5071998c42200e',
    title: 'Reforço no orçamento municipal',
    description: 'Prevê remanejar R$ 3,5 milhões. Destina R$ 2,2 milhões à educação infantil e R$ 600 mil a calçamento, entre outras despesas. Para cobrir parte do remanejamento, reduz em R$ 1 milhão a verba do transporte escolar do ensino fundamental.',
    documentHref: 'https://sapl.floresta.pe.leg.br/media/sapl/public/materialegislativa/2026/7757/projeto_de_lei_n_92-2026.pdf#page=1',
    budget: {
      amount: 3500000, verb: 'remanejar', purpose: 'do orçamento municipal', label: 'Remanejamento',
      allocations: [{ label: 'Educação infantil', amount: 2200000 }, { label: 'Calçamento', amount: 600000 }],
      transport: { reduction: 1000000, documentHref: 'https://sapl.floresta.pe.leg.br/media/sapl/public/materialegislativa/2026/7757/projeto_de_lei_n_92-2026.pdf#page=2' },
    },
  },
  7684: {
    revision: 'f6de8fbbef6cc8f9c02275f84ce85c4b399cc80e7319174a5238defc39f0c116',
    title: '13º salário e adicional de férias',
    description: 'Prevê adicional de um terço nas férias do prefeito e 13º salário para o prefeito e o vice-prefeito. O 13º é proporcional ao tempo de exercício no cargo.',
    documentHref: 'https://sapl.floresta.pe.leg.br/media/sapl/public/materialegislativa/2026/7684/projeto_de_lei_n_75-2026.pdf#page=1',
  },
  7801: {
    revision: '3eec42ee5f688df3c7860afaebc57399da96919b9d1c3827fbbcf5c45beb503e',
    title: 'Pagamento de férias na educação',
    description: 'Autoriza reforçar em R$ 900 mil o orçamento da Educação para pagar férias e o adicional de um terço dos servidores efetivos da educação básica remunerados pelo fundo da educação básica (Fundeb).',
    documentHref: 'https://sapl.floresta.pe.leg.br/media/sapl/public/materialegislativa/2026/7801/projeto_de_lei_n_94-2026.pdf#page=3',
    budget: { amount: 900000, verb: 'destinar', purpose: 'a férias na educação básica', label: 'Férias na educação básica' },
  },
};

export function sessionVoteSelection(question) {
  const text = normalized(question);
  const wantsApproved = /\b(aprovou|aprovaram|aprovad[oa]s?)\b/.test(text);
  const wantsRejected = /\b(rejeitou|rejeitaram|rejeitad[oa]s?)\b/.test(text);
  if (!wantsApproved && !wantsRejected && !/\b(votou|votaram|votad[oa]s?|votac(?:ao|oes)|resultados?)\b/.test(text)) return null;
  if (wantsApproved === wantsRejected) return 'all';
  return wantsApproved ? 'approved' : 'rejected';
}

function explainSubject(matter) {
  const reviewed = integer(matter?.id) ? reviewedProjects[matter.id] : null;
  if (reviewed && reviewed.revision === matter.hash) {
    const { title, description, documentHref, budget } = reviewed;
    return { title, description, documentHref, ...(budget && { budget }) };
  }
  const text = plainText(matter?.data?.summary).replace(/,?\s+e d[áa] outras provid[êe]ncias\.?$/iu, '.');
  if (/^abre no orçamento vigente crédito adicional suplementar\.?$/iu.test(text)) {
    return {
      title: 'Reforço no orçamento municipal',
      description: 'Prevê reforçar verbas já previstas no orçamento municipal. A ementa consultada não informa o valor nem a destinação.',
    };
  }
  const benefits = /^institui o pagamento do terço constitucional de férias e da gratificação natalina \(décimo terceiro subsídio\) ao prefeito do município de Floresta,? e do pagamento da gratificação natalina \(décimo terceiro subsídio\) ao vice-prefeito do município de Floresta\.?$/iu;
  if (benefits.test(text)) return {
    title: '13º salário e adicional de férias',
    description: 'Prevê 13º salário e adicional de um terço nas férias para o prefeito. Para o vice-prefeito, prevê 13º salário.',
  };
  const educationBudget = /^autoriza o poder executivo a abrir crédito adicional suplementar no orçamento vigente da secretaria municipal de educação, destinado ao pagamento de férias (.+)$/iu;
  const education = text.match(educationBudget);
  if (education) return {
    title: 'Pagamento de férias na educação',
    description: 'Autoriza reforçar o orçamento da Educação para pagar férias ' +
      education[1].replace(/remunerados com recursos do fundeb\b/iu, 'pagos com recursos do fundo da educação básica (Fundeb)'),
  };
  return { description: text || 'A descrição desta matéria está indisponível no acervo consultado.' };
}

export function describeSessionVotes(session, selection) {
  const date = session?.session?.data?.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Array.isArray(session.agenda)) return null;
  const dateLabel = date.split('-').reverse().join('/');
  const recorded = session.agenda.filter(item => plainText(item.data?.result));
  const selected = selection === 'approved' ? recorded.filter(item => approved(item.data.result))
    : selection === 'rejected' ? recorded.filter(item => rejected(item.data.result)) : recorded;
  const items = selected.slice(0, 5).map(({ id, section, matter, data }, index) => {
    const type = matter?.type_data?.abbreviation === 'PLO' ? 'Projeto de Lei Ordinária' : plainText(matter?.type_data?.name) || 'Matéria legislativa';
    const number = integer(matter?.data?.number) && integer(matter?.data?.year) ? `${matter.data.number}/${matter.data.year}` : null;
    return {
      id: `${section || 'sessão'}:${id ?? index}`,
      label: number ? `${type} nº ${number}` : type,
      number,
      outcome: plainText(data.result),
      ...explainSubject(matter),
      ...(integer(matter?.id) && { href: '/camara/64/materias/' + matter.id }),
    };
  });
  const allApprovedBills = selected.length && selected.every(item => /^aprovad[oa]$/.test(normalized(item.data.result)) && item.matter?.type_data?.abbreviation === 'PLO');
  const intro = allApprovedBills ? `A Câmara aprovou ${selected.length} ${selected.length === 1 ? 'projeto de lei' : 'projetos de lei'} na sessão de ${dateLabel}, segundo o resultado publicado.`
    : items.length ? `Na sessão de ${dateLabel}, há ${selected.length} ${selected.length === 1 ? 'matéria com resultado publicado' : 'matérias com resultado publicado'}.`
      : recorded.length ? `Na sessão de ${dateLabel}, nenhum dos resultados publicados indica ${selection === 'rejected' ? 'rejeição' : 'aprovação'}.`
        : `A ficha da sessão de ${dateLabel} está disponível. Os resultados das votações estão ausentes no registro consultado.`;
  const sections = items.map(({ label, outcome, description }) => `${label} (${outcome}). ${description}`);
  const featured = items.reduce((best, item) => approved(item.outcome) && item.budget && item.budget.amount > (best?.budget.amount || 0) ? item : best, null);
  return {
    summary: [intro, ...sections].join('\n'),
    sessionVotes: { intro, date: dateLabel, total: selected.length, approvedProjects: allApprovedBills ? selected.length : 0, featuredId: featured?.id, items },
    ...(selected.length > items.length && { limitation: `Exibindo ${items.length} de ${selected.length} resultados publicados. Confira a lista completa na ficha da sessão.` }),
  };
}

import { historiaDeTempoDaBronca } from '@/lib/reportAgeStory';

// Calcula os sinais de urgencia/engajamento de uma bronca.
// story e community sao consumidos pela tela de detalhe (Fase 2);
// o card exibe apenas o chip de maior prioridade (densidade enxuta).
export function computeSignals(report, { ageDays, ageHours }) {
  const isResolved = report.status === 'resolved';
  const support = Number(report.upvotes || 0);
  const comments = Number(report.comments_count || 0);
  const score = support * 2 + comments;
  const isOld = ageDays >= 7;

  const chips = [];

  if (!isResolved && (support >= 30 || score >= 70)) {
    chips.push({ key: 'exploding', variant: 'hot', label: 'Explodindo agora' });
  } else if (!isResolved && (support >= 12 || score >= 28)) {
    chips.push({ key: 'rising', variant: 'rising', label: 'Subindo' });
  }
  // Sem chip para bronca recente: o tempo ja aparece no cabecalho do card
  // ("ha 3h"), entao o chip "Agora" era informacao repetida.

  // Sem chip "Urgente": urgencia e um julgamento que o app fazia por conta
  // propria (recorrente / 14+ dias / 20+ apoios) e carimbava no card. O peso
  // do problema ja se le nos apoios, no tempo e no status.

  if (isResolved && ageHours <= 24) {
    chips.push({ key: 'resolvedToday', variant: 'hot', label: 'Resolvido hoje' });
  }

  // A história e a frase de apoio usam as mesmas contagens do card.
  let story = null;
  if (!isResolved && isOld) {
    story = historiaDeTempoDaBronca(report, ageDays);
  } else if (!isResolved && support >= 30) {
    story = `Mais de ${support} pessoas já apoiaram.`;
  } else if (!isResolved && (support >= 10 || comments >= 5)) {
    story = `${support} apoios e ${comments} comentários — a comunidade está em cima.`;
  }

  let community = null;
  if (support > 0) {
    if (report.user_has_upvoted) {
      const otherSupporters = support - 1;
      community = otherSupporters === 0
        ? 'Você apoiou'
        : `Você e +${otherSupporters} ${otherSupporters === 1 ? 'pessoa' : 'pessoas'} apoiaram`;
    } else {
      community = support === 1 ? '1 pessoa já apoiou' : `${support} pessoas já apoiaram`;
    }
  } else if (comments > 0) {
    community = `${comments} pessoas já comentaram`;
  }

  return { chips, story, community, score };
}

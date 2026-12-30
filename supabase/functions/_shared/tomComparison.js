import { tomPeriod } from './tomPeriods.js';

const formatDate = date => date.split('-').reverse().join('/');

// Compare exactly two explicit, disjoint periods using the same validated query.
export async function compareTomPeriods(query, base, periods, today, answer, planTomQuery) {
  const clarify = summary => ({ ...base, kind: 'clarify', summary });
  if (periods.length !== 2 || query.from || query.to) {
    return clarify('Para comparar, indique dois períodos na pergunta e deixe os filtros de data vazios.');
  }
  const ranges = periods.map(([phrase]) => tomPeriod(phrase, today));
  if (ranges.some(range => !range) || !(ranges[0].to < ranges[1].from || ranges[1].to < ranges[0].from)) {
    return clarify('Escolha dois períodos sem sobreposição para comparar.');
  }
  if (ranges.some(range => range.from > today)) return clarify('Um dos períodos ainda não começou. Escolha dois períodos com dados já disponíveis.');
  const [first, second] = periods;
  const middle = query.question.slice(first.index + first[0].length, second.index);
  if (!/^\s*(?:e|com|versus|vs\.?|,)\s*$/i.test(middle)) {
    return clarify('Use o mesmo filtro para os dois períodos. Por exemplo, “Compare as broncas em 2025 e em 2026”.');
  }
  const subject = (query.question.slice(0, first.index) + ' ' + query.question.slice(second.index + second[0].length))
    .replace(/^(?:compare|comparar|faça uma comparação d[ae]s?)\s+/i, '').trim();
  if (!subject) return clarify('O que você quer comparar nesses períodos?');
  const plan = planTomQuery({ ...query, question: subject });
  const supported = (plan.kind === 'reportInsights' && !plan.insight.unsupported)
    || (plan.kind === 'workInvestment' && plan.metric !== 'breakdown')
    || (plan.kind === 'search' && plan.topics.length === 1 && !plan.metric && !plan.oldestWork && !plan.longestOverdue
      && !plan.terms.length && ['obras', 'broncas', 'peticoes'].includes(plan.topics[0]));
  if (!supported || /^(?:compare|comparar|faça uma comparação)\b/i.test(subject)) {
    return clarify('Posso comparar quantidades de broncas, obras e petições ou valores de obras. Qual indicador você quer consultar?');
  }
  const results = await Promise.all(ranges.map(range => answer({ ...query, ...range, question: subject, periodBasis: 'comparison' })));
  if (results.some(result => result.retryable)) {
    return { ...base, kind: 'search', retryable: true, summary: 'Não consegui confirmar os dois períodos. Tente novamente em instantes.' };
  }
  if (results.some(result => result.kind !== 'search' || !result.summary)) {
    return clarify('Qual indicador você quer comparar nos dois períodos?');
  }
  const comparison = results.map(({ period, summary, workValues, counts, reportTotal }) => ({
    period, summary, workValues, total: reportTotal ?? counts?.[0]?.total,
  }));
  let summary = comparison.map(({ period, summary }) =>
    `De ${formatDate(period.from)} a ${formatDate(period.to)} — ${summary}`).join('\n');
  const [before, after] = comparison;
  if (ranges.some(range => range.to > today)) summary += '\nUm dos períodos ainda está em andamento. Os dados são parciais até ' + formatDate(today) + '.';
  if (plan.kind === 'workInvestment' && plan.metric === 'sum') {
    const values = comparison.map(item => item.workValues);
    if (values.every(value => Number.isSafeInteger(value?.cents))) {
      const delta = after.workValues.cents - before.workValues.cents;
      const difference = (Math.abs(delta) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      summary += delta ? '\nA soma dos valores cadastrados no segundo período foi ' + difference + (delta > 0 ? ' maior.' : ' menor.')
        : '\nAs somas dos valores cadastrados foram iguais.';
      if (values.some(value => value.missing)) summary += ' Há fichas sem valor. A diferença entre os investimentos totais é desconhecida.';
    } else {
      summary += '\nFaltam valores para calcular a diferença entre os períodos.';
    }
  } else if (comparison.every(item => Number.isSafeInteger(item.total)) && (!plan.insight || plan.insight.dimension === 'count')) {
    const delta = after.total - before.total;
    const change = before.total ? (delta / before.total).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' }) : '';
    const difference = Math.abs(delta).toLocaleString('pt-BR') + (Math.abs(delta) === 1 ? ' registro' : ' registros');
    summary += delta ? '\nO segundo período teve ' + difference + (delta > 0 ? ' a mais' : ' a menos')
      + (change ? ' (' + change + ').' : '.') : '\nOs dois períodos tiveram a mesma quantidade de registros.';
  }
  const topic = plan.topics?.[0] || 'broncas';
  const action = {
    obras: { label: 'Ver obras públicas', to: '/obras-publicas' },
    broncas: { label: 'Abrir mapa de broncas', to: '/mapa' },
    peticoes: { label: 'Ver campanhas', to: '/abaixo-assinados' },
  }[topic];
  return { ...base, kind: 'search', comparison, summary, actions: [action],
    ...(plan.kind === 'workInvestment' && plan.metric === 'sum' && { scope: { tool: 'workComparison' } }),
    limitation: [...new Set(results.map(result => result.limitation).filter(Boolean))].join(' ') };
}

const months = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const namedMonth = new RegExp(`^em (${months.join('|')})(?: de (20\\d{2}))?$`);
const monthNumbers = { dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const rollingMonths = `(?:nos )?ultimos (?:[1-9]\\d?|${Object.keys(monthNumbers).join('|')}) meses`;
const datePattern = new RegExp(
  `\\b(?:${rollingMonths}|em (?:${months.join('|')})(?: de 20\\d{2})?|(?:nos? )?ultimos? \\d{1,3} dias?|(?:em|no ano de|de) 20\\d{2}|(?:neste|este|nesse) (?:ano|mes)|(?:(?:no|na) )?(?:mes passado|ano passado|semana passada)|ontem|hoje)\\b`,
  'g',
);
const day = 86_400_000;
const iso = milliseconds => new Date(milliseconds).toISOString().slice(0, 10);

export const tomToday = (now = new Date()) => iso(now.getTime() - 3 * 3600_000);

export function periodPhrases(text) {
  return [...text.matchAll(datePattern)];
}

export function periodContinuation(question) {
  const phrase = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/[?!.]+$/, '').trim().replace(/^(?:e\s+)?(?:(?:so|apenas|tambem)\s+)?/, '');
  return periodPhrases(phrase)[0]?.[0] === phrase ? phrase : null;
}

export function tomPeriod(phrase, today) {
  const time = Date.parse(today);
  const interval = phrase.match(/ultimos (\w+) meses$/);
  if (interval) {
    const count = monthNumbers[interval[1]] || Number(interval[1]);
    if (!Number.isInteger(count) || count < 1 || count > 99) return null;
    const [year, month, date] = today.split('-').map(Number);
    const last = new Date(Date.UTC(year, month - count, 0)).getUTCDate();
    // Include today and exclude the corresponding day at the start of the interval.
    return { from: iso(Date.UTC(year, month - 1 - count, Math.min(date, last) + 1)), to: today };
  }
  const days = phrase.match(/ultimos? (\d{1,3}) dias?/);
  if (days) return Number(days[1]) > 0 ? { from: iso(time - (Number(days[1]) - 1) * day), to: today } : null;
  const month = phrase.match(namedMonth);
  if (month) {
    const index = months.indexOf(month[1]);
    const year = month[2] ? Number(month[2]) : Number(today.slice(0, 4)) - Number(index + 1 > Number(today.slice(5, 7)));
    return { from: iso(Date.UTC(year, index, 1)), to: iso(Date.UTC(year, index + 1, 0)) };
  }
  const year = phrase.match(/20\d{2}$/)?.[0];
  if (year) return { from: year + '-01-01', to: year + '-12-31' };
  if (phrase === 'hoje') return { from: today, to: today };
  if (phrase === 'ontem') return { from: iso(time - day), to: iso(time - day) };
  if (phrase.endsWith('semana passada')) {
    const monday = time - ((new Date(time).getUTCDay() + 6) % 7) * day;
    return { from: iso(monday - 7 * day), to: iso(monday - day) };
  }
  if (phrase.endsWith('ano passado')) {
    const past = Number(today.slice(0, 4)) - 1;
    return { from: past + '-01-01', to: past + '-12-31' };
  }
  if (phrase.endsWith('mes passado')) {
    const firstOfMonth = Date.parse(today.slice(0, 7) + '-01');
    const lastOfPrevious = iso(firstOfMonth - day);
    return { from: lastOfPrevious.slice(0, 7) + '-01', to: lastOfPrevious };
  }
  return { from: phrase.endsWith('mes') ? today.slice(0, 7) + '-01' : today.slice(0, 4) + '-01-01', to: today };
}

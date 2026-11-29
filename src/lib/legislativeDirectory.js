const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

export const legislativeDirectorySorts = [
  ['nome', 'Nome (A–Z)'],
  ['presences', 'Mais presenças registradas'],
  ['justified', 'Mais ausências justificadas'],
  ['laws', 'Mais propostas de lei'],
  ['honors', 'Mais homenagens'],
  ['neighborhood_requests', 'Mais pedidos para os bairros'],
  ['votes_no', 'Mais votos “não”'],
];

export function legislativeDirectoryParty(person) {
  return (Object.hasOwn(person, 'party') ? person.party : person.councilor?.party)?.trim() || '';
}

export function legislativeDirectoryRows(people, { search = '', party = '', order = 'nome', activeOnly = true } = {}) {
  const terms = normalize(search).trim().split(/\s+/).filter(Boolean);
  const selectedParty = normalize(party);
  return people.filter(person => {
    if (activeOnly && person.current_mandate !== true) return false;
    if (selectedParty && normalize(legislativeDirectoryParty(person)) !== selectedParty) return false;
    const names = normalize(`${person.data.name ?? ''} ${person.data.parliamentary_name ?? ''}`);
    return terms.every(term => names.includes(term));
  }).sort((a, b) => {
    if (order !== 'nome') {
      const difference = (b.activity?.[order] ?? -1) - (a.activity?.[order] ?? -1);
      if (difference) return difference;
    }
    return collator.compare(a.data.parliamentary_name || a.data.name, b.data.parliamentary_name || b.data.name) || a.id - b.id;
  });
}

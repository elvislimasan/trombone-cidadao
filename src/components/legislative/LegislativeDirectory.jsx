import React, { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import LegislativeResponsivePanel from './LegislativeResponsivePanel';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { legislativeMatterFilters, legislativePath } from '@/lib/legislative';
import { legislativeDirectoryParty, legislativeDirectoryRows, legislativeDirectorySorts } from '@/lib/legislativeDirectory';
import { legislativePresenceRatio } from '@/lib/legislativeProfile';
import LegislativeViewMenu from './LegislativeViewMenu';
import './legislative-directory.css';

const number = new Intl.NumberFormat('pt-BR');
const count = value => value == null ? '—' : number.format(value);
const metrics = [
  ['laws', 'Propostas de lei', 'leis'],
  ['honors', 'Homenagens', 'homenagens'],
  ['neighborhood_requests', 'Pedidos para os bairros', 'melhorias'],
  ['votes_no', 'Votos “não”'],
];

function DirectorySelect({ label, name, value, onChange, children }) {
  const id = useId();
  return <div className="legislative-directory-field">
    <label htmlFor={id}>{label}</label>
    <span className="legislative-directory-select">
      <select id={id} name={name} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  </div>;
}

function LegislativeBadge({ person, directoryActivity, cityId, filters }) {
  const { data, activity, councilor } = person;
  const name = data.parliamentary_name || data.name;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
  const party = legislativeDirectoryParty(person);
  const profilePath = legislativePath(cityId, `/vereadores/${person.id}`);
  const period = legislativeMatterFilters({ start: filters.start, end: filters.end });
  const profile = `${profilePath}?${period}`;
  const ratio = legislativePresenceRatio(directoryActivity, activity);
  const mandate = person.current_mandate === true ? 'Mandato atual' : person.current_mandate === false ? 'Fora do mandato atual' : 'Mandato em conferência';

  return <article className="legislative-person">
    <div className="legislative-person-identity">
      <Avatar aria-hidden="true" className="legislative-person-photo">
        <AvatarImage src={councilor?.photo_url || data.photo_url || undefined} alt="" width={80} height={80} className="object-cover" />
        <AvatarFallback className="legislative-person-avatar">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <h2>{name}</h2>
        {data.name && data.name !== name && <p>{data.name}</p>}
        <div className="legislative-person-meta">
          {party && <span className="legislative-person-party" translate="no">{party}</span>}
          <span>{mandate}</span>
        </div>
      </div>
    </div>
    <div className="legislative-person-results">
      <Link className="legislative-person-attendance" to={`${profile}&aba=presencas`}>
        <span className="legislative-directory-ring" style={{ '--presence': `${ratio ?? 0}%` }} aria-hidden="true">
          <strong>{ratio == null ? '—' : `${count(ratio)}%`}</strong>
        </span>
        <span className="min-w-0">
          <strong>{activity?.presences == null ? 'Presenças indisponíveis' : `${count(activity.presences)} de ${count(directoryActivity?.sessions)} sessões`}</strong>
          <span>{activity?.justified == null ? 'Ausências justificadas indisponíveis' : `${count(activity.justified)} ${activity.justified === 1 ? 'ausência justificada' : 'ausências justificadas'}`}</span>
        </span>
        <span className="sr-only">{ratio != null && `${count(ratio)}% de presenças registradas. `}Ver presenças de {name}</span>
      </Link>
      <dl className="legislative-person-metrics">
        {metrics.map(([key, label, group]) => {
          const href = group ? `${legislativePath(cityId, '/materias')}?${legislativeMatterFilters({ start: filters.start, end: filters.end, parliamentarianId: person.id, group })}` : `${profile}&aba=votos`;
          return <div key={key}><dt>{label}</dt><dd>
            {activity?.[key] == null ? <span><span aria-hidden="true">—</span><span className="sr-only">Dado indisponível</span></span> : <Link to={href} aria-label={`${label} de ${name}: ${count(activity[key])}`}>{count(activity[key])}</Link>}
          </dd></div>;
        })}
      </dl>
    </div>
    <div className="legislative-person-links">
      <Link className="legislative-person-primary" to={profile}>Ver atuação na Câmara <ArrowRight size={16} aria-hidden="true" /></Link>
      <div>
        {person.source_url && <a href={person.source_url} target="_blank" rel="noreferrer">Ficha oficial</a>}
        {councilor && <Link to={`/vereadores/${cityId}/${councilor.slug}`}>Perfil no Trombone</Link>}
      </div>
    </div>
  </article>;
}

export default function LegislativeDirectory({ data, cityId, filters, params, update, presentation, periodControl }) {
  const searchId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const confirmed = data.membership?.complete === true;
  const activeOnly = params.get('cadastro') !== 'todos';
  const party = params.get('partido') || '';
  const order = params.get('ordem') || 'nome';
  const parties = useMemo(() => [...new Set(data.parliamentarians.map(legislativeDirectoryParty).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')), [data.parliamentarians]);
  const availableOrder = legislativeDirectorySorts.some(([key]) => key === order) ? order : 'nome';
  const activeFilters = [party, !activeOnly, availableOrder !== 'nome'].filter(Boolean).length;
  const people = legislativeDirectoryRows(data.parliamentarians, { search: filters.search, party, order: availableOrder, activeOnly });

  return <>
    <div className="legislative-directory-controls">
      <div className="legislative-directory-field legislative-directory-search">
        <label htmlFor={searchId} className="sr-only">Buscar vereador por nome</label>
        <span>
          <Search size={17} aria-hidden="true" />
          <input id={searchId} type="search" name="busca" value={filters.search} maxLength={200} autoComplete="off" placeholder="Buscar vereador pelo nome" onChange={event => update({ busca: event.target.value })} />
        </span>
      </div>
      <div className="legislative-directory-actions">
        {periodControl}
        <LegislativeResponsivePanel title="Filtrar vereadores" open={filtersOpen} onOpenChange={setFiltersOpen}
          trigger={<Button variant="outline" className="legislative-toolbar-button" aria-label="Abrir filtros de vereadores"><SlidersHorizontal size={17} aria-hidden="true" /><span>Filtros</span>{activeFilters > 0 && <span className="legislative-filter-count">{activeFilters}</span>}</Button>}
          footer={<><Button type="button" variant="ghost" onClick={() => update({ partido: null, cadastro: null, ordem: null })}>Limpar filtros</Button><Button type="button" onClick={() => setFiltersOpen(false)}>Concluir</Button></>}>
          <div className="legislative-filter-form">
            <DirectorySelect label="Partido" name="partido" value={party} onChange={value => update({ partido: value })}>
              <option value="">Todos</option>
              {party && !parties.includes(party) && <option value={party}>{party}</option>}
              {parties.map(name => <option value={name} key={name}>{name}</option>)}
            </DirectorySelect>
            <DirectorySelect label="Cadastro" name="cadastro" value={activeOnly ? 'ativos' : 'todos'} onChange={value => update({ cadastro: value === 'todos' ? value : null })}>
              <option value="ativos">Mandato atual</option>
              <option value="todos">Todos os cadastros</option>
            </DirectorySelect>
            <DirectorySelect label="Ordenar por" name="ordem" value={availableOrder} onChange={value => update({ ordem: value === 'nome' ? null : value })}>
              {legislativeDirectorySorts.map(([key, label]) => <option key={key} value={key} disabled={key !== 'nome' && !data.parliamentarians.some(person => person.activity?.[key] != null)}>{label}</option>)}
            </DirectorySelect>
          </div>
        </LegislativeResponsivePanel>
        <LegislativeViewMenu presentation={presentation} />
      </div>
    </div>
    <p className="legislative-directory-status" role="status">{activeOnly && !confirmed ? 'Mandatos atuais em conferência' : `${count(people.length)} ${people.length === 1 ? 'vereador encontrado' : 'vereadores encontrados'}`}</p>
    {!confirmed && <p className="legislative-inline-warning">A identificação dos mandatos atuais aguarda atualização do acervo. Os registros históricos estão em “Todos os cadastros”.</p>}
    <div className="legislative-directory" data-layout={presentation.layout}>
      {people.map(person => <LegislativeBadge key={person.id} person={person} directoryActivity={data.activity} cityId={cityId} filters={filters} />)}
    </div>
    {!people.length && (!activeOnly || confirmed) && <p className="legislative-notice">Nenhum parlamentar encontrado neste filtro.</p>}
    {people.length > 0 && <details className="legislative-directory-method"><summary>Como os indicadores são calculados</summary><p>As propostas seguem os grupos do Radar, classificados por regras automáticas e revisão. As presenças registradas são comparadas com as sessões no período. Afastamentos, suplências e tempo de mandato exigem consulta à ficha oficial. O acervo confirma ausências justificadas.</p></details>}
  </>;
}

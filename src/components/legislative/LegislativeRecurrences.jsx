import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { legislativeDate, legislativePath, LEGISLATIVE_SERVICES } from '@/lib/legislative';
import { legislativePlaceSummary, legislativeServiceColors } from '@/lib/legislativeVisuals';
import { LegislativeAuthors } from './LegislativeComponents';

const number = value => value == null ? '—' : new Intl.NumberFormat('pt-BR').format(value);
const time = value => value ? new Date(`${String(value).slice(0, 10)}T12:00:00Z`).getTime() : NaN;
const monthYear = value => value ? new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${String(value).slice(0, 10)}T12:00:00Z`)).replace('.', '') : '';

/* Places where the first and last request fall on the period axis. */
function Timeline({ group, start, end }) {
  const from = time(start), to = time(end), first = time(group.first_date), last = time(group.last_date);
  if (![from, to, first, last].every(Number.isFinite) || to <= from) return null;
  const at = value => `${Math.min(100, Math.max(0, (value - from) / (to - from) * 100))}%`;
  return <div className="legislative-place-timeline-bar" role="img" aria-label={`Primeiro pedido em ${legislativeDate(group.first_date)}, mais recente em ${legislativeDate(group.last_date)}`}>
    <span className="legislative-place-span" style={{ left: at(first), width: `calc(${at(last)} - ${at(first)})` }} />
    <i style={{ left: at(first) }} /><i style={{ left: at(last) }} data-last />
  </div>;
}

export default function LegislativeRecurrences({ data, cityId, layout = 'cards', filters = {} }) {
  const [service, setService] = useState('');
  const summary = legislativePlaceSummary(data.groups);
  const groups = data.groups.filter(group => !service || group.service === service);
  return <>
    <section className="legislative-sessions-summary legislative-places-summary" aria-label="Resumo dos locais exibidos">
      <div className="legislative-sessions-summary-copy">
        <p className="legislative-summary-lede"><strong>{number(summary.places)} {summary.places === 1 ? 'local' : 'locais'}</strong> com pedidos repetidos, somando <strong>{number(summary.matters)} {summary.matters === 1 ? 'pedido' : 'pedidos'}</strong>{summary.reviewed ? `. ${number(summary.reviewed)} ${summary.reviewed === 1 ? 'grupo revisado' : 'grupos revisados'}.` : '.'}</p>
        <p className="legislative-inline-warning">Repetição não comprova falta de atendimento. Locais automáticos são estimativas.</p>
      </div>
    </section>
    {data.groups.length > 0 && <div className="legislative-place-controls"><h2>Ocorrências por local</h2><div role="group" aria-label="Filtrar ocorrências por serviço"><button type="button" aria-pressed={!service} onClick={() => setService('')}>Todos <span>{number(summary.places)}</span></button>{summary.services.map(row => <button type="button" key={row.key} aria-pressed={service === row.key} onClick={() => setService(current => current === row.key ? '' : row.key)} style={{ '--place-color': legislativeServiceColors[row.key] || legislativeServiceColors.outros }}><i aria-hidden="true" />{LEGISLATIVE_SERVICES[row.key] || 'Outro serviço'} <span>{number(row.value)}</span></button>)}</div></div>}
    {data.groups.length > 0 && filters.start && filters.end && <div className="legislative-place-axis" aria-hidden="true"><span>{monthYear(filters.start)}</span><span>{monthYear(filters.end)}</span></div>}
    <div className="legislative-recurrences" data-layout={layout}>{groups.map(group => <article id={`ocorrencia-${data.groups.indexOf(group)}`} className="legislative-recurrence-card" key={`${group.location_key}-${group.service}`} style={{ '--place-color': legislativeServiceColors[group.service] || legislativeServiceColors.outros }}>
      <strong className="legislative-request-count" aria-label={`${group.total} pedidos`}>{number(group.total)}<span aria-hidden="true">{group.total === 1 ? 'pedido' : 'pedidos'}</span></strong>
      <div className="legislative-place-main">
        <h3>{group.location}</h3>
        <p className="legislative-place-meta"><span className="legislative-place-service"><i aria-hidden="true" />{LEGISLATIVE_SERVICES[group.service] || 'Serviço não informado'}</span>{group.neighborhood && <span>{group.neighborhood}</span>}<span>{group.reviewed ? 'Local revisado' : 'Local estimado'}</span></p>
      </div>
      <div className="legislative-place-when">
        <Timeline group={group} start={filters.start} end={filters.end} />
        <p><span>Primeiro: {legislativeDate(group.first_date)}</span><span>Último: {legislativeDate(group.last_date)}</span></p>
      </div>
      <span className="legislative-unverified"><HelpCircle size={14} aria-hidden="true" />Atendimento ainda não verificado</span>
      <details className="legislative-recurrence-records"><summary>Ver pedidos e autores<ChevronDown size={17} aria-hidden="true" /></summary><ul>{group.matters.map(matter => <li key={matter.id}><div className="mb-1 flex flex-wrap gap-3"><Link className="text-brand" to={legislativePath(cityId, `/materias/${matter.id}`)}>Matéria {matter.number}/{matter.year}</Link>{matter.source_url && <a className="text-xs text-brand" href={matter.source_url} target="_blank" rel="noreferrer">Fonte oficial</a>}</div><LegislativeAuthors authors={matter.authors} cityId={cityId} /></li>)}</ul></details>
    </article>)}</div>
    {!data.groups.length && <p className="legislative-state">Nenhuma possível repetição identificada neste filtro. A busca textual pode localizar pedidos sem endereço extraído.</p>}
    {data.total > data.groups.length && <p className="legislative-notice">Exibindo {data.groups.length} de {data.total} grupos. Filtre por rua, bairro ou período para restringir.</p>}
  </>;
}

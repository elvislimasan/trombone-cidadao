import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import useLegislativeData from '@/hooks/useLegislativeData';
import { legislativeDate, legislativeMatterFilters, legislativePath, LEGISLATIVE_SERVICES } from '@/lib/legislative';
import { legislativeChartScale } from '@/lib/legislativeCharts';
import { legislativeRecentMonths } from '@/lib/legislativeVisuals';
import LegislativeDateBadge from './LegislativeDateBadge';

const number = value => value == null ? '—' : new Intl.NumberFormat('pt-BR').format(value);

/* Closing row of the overview: the latest sessions and the streets asked about more than once. */
export default function LegislativeRadarMore({ cityId, filters, sessions }) {
  const period = { start: filters.start, end: filters.end };
  const places = useLegislativeData(cityId, 'recurrences', { ...period, page: 1 });
  const groups = places.data?.state === 'ready' ? [...places.data.groups].sort((a, b) => b.total - a.total || (b.last_date || '').localeCompare(a.last_date || '')).slice(0, 5) : [];
  const metrics = sessions?.session_metrics;
  const months = metrics ? legislativeRecentMonths(metrics.months, filters) : [];
  const scale = legislativeChartScale(months.map(month => month.value));
  const query = legislativeMatterFilters(period);
  const facts = metrics ? [metrics.finished != null && `${number(metrics.finished)} finalizadas`, metrics.minutes != null && `${number(metrics.minutes)} atas publicadas`, metrics.videos != null && `${number(metrics.videos)} vídeos`].filter(Boolean) : [];
  if (!sessions && !groups.length) return null;
  return <div className="legislative-radar-more">
    {sessions && <section className="legislative-radar-card" aria-labelledby="radar-sessions">
      <div className="legislative-section-heading"><h2 id="radar-sessions">Sessões</h2><Link to={legislativePath(cityId, `/sessoes?${query}`)}>Arquivo completo<ArrowUpRight size={15} aria-hidden="true" /></Link></div>
      {facts.length > 0 && <p className="legislative-radar-card-note">{facts.join(' · ')}</p>}
      {months.length > 1 && <div className="legislative-radar-months">
        <div className="legislative-radar-month-bars" role="img" aria-label={`Sessões por mês: ${months.map(month => `${month.label} ${month.value}`).join(', ')}`}>{months.map((month, index) => <span key={month.key} data-current={index === months.length - 1 || undefined} style={{ height: `${Math.max(4, month.value / scale.max * 100)}%` }} />)}</div>
        <div className="legislative-radar-month-labels" aria-hidden="true">{months.map(month => <span key={month.key}>{month.label}</span>)}</div>
      </div>}
      <ul className="legislative-radar-list">{sessions.sessions.slice(0, 3).map(session => <li key={session.id}><Link to={legislativePath(cityId, `/sessoes/${session.id}`)}><LegislativeDateBadge value={session.data.date} /><span className="legislative-radar-list-title">{session.data.label}</span><span className="legislative-radar-list-meta">{[session.data.minutes_url && 'Ata', session.data.agenda_url && 'Pauta', session.data.video_url && 'Vídeo'].filter(Boolean).join(' · ')}</span></Link></li>)}</ul>
      {!sessions.sessions.length && <p className="legislative-empty-copy">Nenhuma sessão neste período.</p>}
    </section>}
    {groups.length > 0 && <section className="legislative-radar-card" aria-labelledby="radar-places">
      <div className="legislative-section-heading"><h2 id="radar-places">Pedidos que se repetem</h2><Link to={legislativePath(cityId, `/demandas?${query}`)}>Ver bairros<ArrowUpRight size={15} aria-hidden="true" /></Link></div>
      <p className="legislative-radar-card-note">Locais citados em mais de um pedido. Repetição não comprova falta de atendimento.</p>
      <ul className="legislative-radar-list">{groups.map(group => <li key={`${group.location_key}-${group.service}`}><Link to={legislativePath(cityId, `/demandas?${query}`)}><strong className="legislative-radar-count">{number(group.total)}</strong><span className="legislative-radar-list-title">{group.location}{group.neighborhood ? `, ${group.neighborhood}` : ''}<small>{LEGISLATIVE_SERVICES[group.service] || 'Serviço não informado'} · último pedido em {legislativeDate(group.last_date)}</small></span></Link></li>)}</ul>
    </section>}
  </div>;
}

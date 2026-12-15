import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, FileText, Video } from 'lucide-react';
import { legislativePath } from '@/lib/legislative';
import { legislativeChartScale } from '@/lib/legislativeCharts';
import { legislativeRecentMonths } from '@/lib/legislativeVisuals';
import { LegislativePagination } from './LegislativeComponents';
import LegislativeDateBadge from './LegislativeDateBadge';

const number = value => value == null ? '—' : new Intl.NumberFormat('pt-BR').format(value);
const monthTitle = value => {
  const date = new Date(`${String(value).slice(0, 7)}-01T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return 'Data não informada';
  const text = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
};

function monthGroups(sessions) {
  const groups = [];
  for (const session of sessions) {
    const key = String(session.data.date || '').slice(0, 7);
    if (groups.at(-1)?.key !== key) groups.push({ key, sessions: [] });
    groups.at(-1).sessions.push(session);
  }
  return groups;
}

export default function LegislativeSessions({ data, cityId, layout, onPage, filters, onPeriodChange }) {
  const metrics = data.session_metrics;
  const months = metrics ? legislativeRecentMonths(metrics.months, filters) : [];
  const scale = legislativeChartScale(months.map(month => month.value));
  const selectedMonth = months.find(month => month.start === filters.start && month.end === filters.end)?.key;
  const facts = metrics ? [
    metrics.finished != null && `${number(metrics.finished)} ${metrics.finished === 1 ? 'finalizada' : 'finalizadas'}`,
    metrics.minutes != null && `${number(metrics.minutes)} ${metrics.minutes === 1 ? 'ata publicada' : 'atas publicadas'}`,
    metrics.videos != null && `${number(metrics.videos)} ${metrics.videos === 1 ? 'vídeo' : 'vídeos'}`,
  ].filter(Boolean) : [];
  return <>
    <section className="legislative-sessions-summary" aria-label="Resumo das sessões no período">
      <div className="legislative-sessions-summary-copy">
        <p className="legislative-summary-lede"><strong>{number(data.total)} {data.total === 1 ? 'sessão' : 'sessões'}</strong> no período{facts.length ? `: ${facts.join(', ')}.` : '.'}</p>
        {metrics?.types?.length > 0 && <ul className="legislative-summary-tags" aria-label="Sessões por tipo">{metrics.types.slice(0, 5).map(row => <li key={row.id || row.label}>{row.label} <strong>{number(row.total)}</strong></li>)}</ul>}
      </div>
      {months.length > 0 && <div className="legislative-month-picker">
        <p id="legislative-month-label">Sessões por mês · escolha um mês para filtrar</p>
        <ul aria-labelledby="legislative-month-label" style={{ '--month-count': months.length }}>{months.map(month => <li key={month.key}><button type="button" aria-pressed={selectedMonth === month.key} onClick={() => onPeriodChange({ inicio: month.start, fim: month.end })} aria-label={`${month.value} sessões em ${month.label} de ${month.year}. Filtrar mês`}><span className="legislative-month-bar" aria-hidden="true"><span style={{ height: `${Math.max(6, month.value / scale.max * 100)}%` }} /></span><strong>{month.value}</strong><span>{month.label}</span></button></li>)}</ul>
      </div>}
    </section>
    <div className="legislative-section-heading"><h2>Arquivo de sessões</h2></div>
    <div className="legislative-session-feed" data-layout={layout}>{monthGroups(data.sessions).map(group => <section className="legislative-session-month" key={group.key} aria-label={monthTitle(group.key)}>
      <h3 className="legislative-feed-date">{monthTitle(group.key)} <span>{group.sessions.length}</span></h3>
      {group.sessions.map(session => {
        const docs = [['Ata', session.data.minutes_url, FileText], ['Pauta', session.data.agenda_url, FileText], ['Vídeo', session.data.video_url, Video]].filter(([, url]) => url);
        return <article className="legislative-session-card" key={session.id}>
          <LegislativeDateBadge value={session.data.date} />
          <div className="legislative-session-main">
            <h4><Link to={legislativePath(cityId, `/sessoes/${session.id}`)}>{session.data.label}</Link></h4>
            <span className="legislative-session-status" data-finished={session.data.finished}>{session.data.finished === true ? <><CheckCircle2 size={14} aria-hidden="true" />Finalizada</> : session.data.finished === false ? 'Não finalizada' : 'Situação não informada'}</span>
          </div>
          <div className="legislative-session-docs">{docs.map(([label, url, Icon]) => <a key={label} href={url} target="_blank" rel="noreferrer" aria-label={`${label}: ${session.data.label}`}><Icon size={15} aria-hidden="true" />{label}</a>)}{!docs.length && <span>Sem documentos publicados</span>}</div>
          <a className="legislative-session-source" href={session.source_url} target="_blank" rel="noreferrer" aria-label={`Fonte oficial: ${session.data.label}`}>Fonte<ArrowUpRight size={14} aria-hidden="true" /></a>
        </article>;
      })}
    </section>)}</div>
    {!data.total && <p className="legislative-notice">Nenhuma sessão cadastrada neste período.</p>}
    <LegislativePagination page={data.page} total={data.total} onChange={onPage} />
  </>;
}

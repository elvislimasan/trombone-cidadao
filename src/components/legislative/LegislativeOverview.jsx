import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3 } from 'lucide-react';
import { legislativeMatterFilters, legislativePath } from '@/lib/legislative';
import { LegislativeMatterList } from './LegislativeComponents';
import LegislativeCharts from './LegislativeCharts';
import LegislativeAttendance from './LegislativeAttendance';
import LegislativeProposalSummary from './LegislativeProposalSummary';
import LegislativeRadarMore from './LegislativeRadarMore';

const number = value => new Intl.NumberFormat('pt-BR').format(value);

export default function LegislativeOverview({ data, cityId, filters, presentation, sessions }) {
  const base = legislativePath(cityId);
  return <>
    <div className="legislative-radar-main">
    {presentation.summary && <div className="legislative-radar-highlights"><LegislativeProposalSummary data={data} cityId={cityId} filters={filters} /><LegislativeCharts data={data} cityId={cityId} filters={filters} typesOnly /></div>}
    <div className={`legislative-overview-layout ${presentation.distribution ? 'has-distribution' : ''}`}>
      <section className="legislative-recent-panel"><div className="legislative-section-heading"><h2>Últimas propostas</h2><Link to={`${base}/materias?${legislativeMatterFilters(filters)}`}>{data.total > (presentation.mobile ? 6 : 8) ? `Ver as ${number(data.total)}` : 'Ver todas'}<ArrowUpRight size={15} aria-hidden="true" /></Link></div>
        <LegislativeMatterList matters={data.matters.slice(0, presentation.mobile ? 6 : 8)} cityId={cityId} layout="list" grouped />
        {!data.total && <p className="legislative-notice">Nenhuma proposta encontrada neste período e filtro.</p>}
      </section>
      {presentation.distribution && <aside className="legislative-panel legislative-distribution-panel"><h2 className="flex items-center gap-2"><BarChart3 size={18} />Tipos oficiais</h2><div className="legislative-distribution">{data.distribution.map(type => <div key={type.id}><Link to={`${base}/materias?${legislativeMatterFilters({ ...filters, typeId: type.id })}`}><span>{type.name}</span><strong>{type.total}</strong></Link><meter min={0} max={Math.max(1, data.total)} value={type.total} aria-label={`${type.name}: ${type.total}`} /></div>)}</div></aside>}
    </div>
    </div>
    <LegislativeAttendance cityId={cityId} filters={{ start: filters.start, end: filters.end }} />
    <LegislativeRadarMore cityId={cityId} filters={filters} sessions={sessions} />
  </>;
}

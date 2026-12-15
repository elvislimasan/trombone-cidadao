import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, NavLink, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, LayoutGrid, Users, CalendarDays, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCity } from '@/contexts/CityContext';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';
import useLegislativeData from '@/hooks/useLegislativeData';
import { legislativeFilters, legislativePath, legislativeRpc, LEGISLATIVE_GROUPS } from '@/lib/legislative';
import { legislativeGroupChart } from '@/lib/legislativeCharts';
import { LegislativeState, LegislativeMatterList, LegislativePagination } from '@/components/legislative/LegislativeComponents';
import '@/components/legislative/legislative.css';
import '@/components/legislative/legislative-workspace.css';
import '@/components/legislative/legislative-analytics.css';
import '@/components/legislative/legislative-attendance.css';
import '@/components/legislative/legislative-places-sessions.css';
import Filters from '@/components/legislative/LegislativeFilters';
import Directory from '@/components/legislative/LegislativeDirectory';
import LegislativeParliamentarian from '@/components/legislative/LegislativeParliamentarian';
import LegislativeRecurrences from '@/components/legislative/LegislativeRecurrences';
import LegislativePageInfo from '@/components/legislative/LegislativePageInfo';
import LegislativeOverview from '@/components/legislative/LegislativeOverview';
import LegislativeSalaryClock from '@/components/legislative/LegislativeSalaryClock';
import LegislativeSessions from '@/components/legislative/LegislativeSessions';
import LegislativeCityPicker from '@/components/legislative/LegislativeCityPicker';
import useLegislativeView from '@/hooks/useLegislativeView';
import useLegislativePeriod from '@/hooks/useLegislativePeriod';
import LegislativeWorkspace from '@/components/legislative/LegislativeWorkspace';
import MatterDetail from '@/components/legislative/LegislativeMatterDetail';
import SessionDetail from '@/components/legislative/LegislativeSessionDetail';
import '@/components/legislative/legislative-redesign.css';

export function LegislativeEntry() {
  const { activeCityId } = useCity();
  return <Navigate replace to={legislativePath(activeCityId || 64)} />;
}

function CorrectionForm({ cityId, matterId, context }) {
  const { user } = useAuth();const [message, setMessage] = useState('');const [state, setState] = useState('');const [busy, setBusy] = useState(false);
  return <details data-legislative-correction className="legislative-method"><summary>Informar erro</summary><div>{!user ? <Button asChild variant="outline"><Link to="/login">Entre para informar um erro</Link></Button> : <form className="legislative-review-form" onSubmit={async event => {
    event.preventDefault();if (busy) return;setBusy(true);setState('');
    try { await legislativeRpc(supabase, 'legislative_report_error', { p_city: Number(cityId), p_matter: matterId == null ? null : Number(matterId), p_message: [context, message.trim()].filter(Boolean).join('\n') });setMessage('');setState('Solicitação enviada para revisão.'); } catch (error) { setState(error.message); } finally { setBusy(false); }
  }}><label>O que precisa ser conferido?<textarea required minLength={10} maxLength={2800} value={message} onChange={event => setMessage(event.target.value)} /></label><Button disabled={busy} className="w-fit">{busy ? 'Enviando…' : 'Enviar para revisão'}</Button><p role="status">{state}</p></form>}</div></details>;
}

const number = value => new Intl.NumberFormat('pt-BR').format(value);

/* The overview opens with the period in one sentence; each figure links to its list. */
function RadarLede({ data, sessions, city }) {
  const total = data.metrics?.matters;
  const requests = legislativeGroupChart(data.groups).rows.find(row => row.key === 'melhorias')?.value;
  if (total == null) return null;
  const chamber = city?.name ? `a Câmara de ${city.name}` : 'a Câmara';
  return <p className="legislative-lede">Neste período, {chamber} {sessions ? <>fez <strong>{number(sessions.total)} {sessions.total === 1 ? 'sessão' : 'sessões'}</strong> e </> : null}registrou <strong>{number(total)} {total === 1 ? 'proposta' : 'propostas'}</strong>.{requests > 0 && <> Destas, <strong className="is-accent">{number(requests)} {requests === 1 ? 'pede' : 'pedem'} melhorias nos bairros</strong>.</>}</p>;
}

export default function LegislativePage({ view = 'overview' }) {
  const { cityId, matterId, sessionId, parliamentarianId } = useParams();const { cities } = useCity();const navigate = useNavigate();const [searchParams, setParams] = useSearchParams();const [revision, setRevision] = useState(0);
  const params = useLegislativePeriod(searchParams, setParams);
  const presentation = useLegislativeView();
  const filters = legislativeFilters(params);const invalidPeriod = filters.end < filters.start;
  const period = { start: filters.start, end: filters.end };
  const rpcFilters = ['matter', 'session'].includes(view) ? { id: Number(matterId || sessionId) } : view === 'directory' ? period : { ...period, search: filters.search, territory: filters.territory, group_key: filters.group, parliamentarian_id: view === 'parliamentarian' ? Number(parliamentarianId) : filters.parliamentarianId, type_id: filters.typeId, councilor_id: filters.councilorId, topic: filters.topic, location: params.get('local') || null, page: filters.page };
  const query = useLegislativeData(invalidPeriod ? null : cityId, view, rpcFilters, revision);
  const data = query.data;const ready = data?.state === 'ready' && !invalidPeriod;
  const sessionsQuery = useLegislativeData(view === 'overview' && ready ? cityId : null, 'sessions', { ...period, page: 1 }, revision);
  const sessionsData = sessionsQuery.data?.state === 'ready' ? sessionsQuery.data : null;
  const update = changes => setParams(current => { const next = new URLSearchParams(current);for (const [key, value] of Object.entries(changes)) { if (value === '' || value == null) next.delete(key);else next.set(key, String(value)); }if (!('pagina' in changes)) next.delete('pagina');return next; }, { replace: true });
  const city = cities.find(item => String(item.id) === String(cityId));
  const title = { parliamentarian: data?.parliamentarian?.data.parliamentary_name || 'Ficha parlamentar', overview: 'Radar legislativo', matters: 'Matérias', directory: 'Vereadores', sessions: 'Sessões', recurrences: 'Demandas recorrentes', matter: data?.matter ? `${data.matter.type_data.abbreviation} ${data.matter.data.number}/${data.matter.data.year}` : 'Matéria legislativa', session: 'Sessão da Câmara' }[view];
  const nav = [['', 'Visão geral', LayoutGrid], ['/vereadores', 'Vereadores', Users], ['/materias', 'Propostas', FileText], ['/sessoes', 'Sessões', CalendarDays], ['/demandas', 'Bairros', MapPin]];
  const base = legislativePath(cityId);
  return <main className="legislative-page legislative-public-page page-shell-fluid" data-layout={presentation.layout} data-view={view}><Helmet><title>{title} · {city?.name || 'Câmara'} | Trombone Cidadão</title><meta name="description" content="Consulte propostas, autores, sessões e votações da Câmara com acesso às fontes oficiais." /></Helmet>
    <LegislativeWorkspace heading={<header className="legislative-heading" data-hero={view === 'overview' || undefined}>
      <div className="legislative-hero-copy">
        <div className="legislative-heading-actions"><LegislativeCityPicker cityId={cityId} cities={cities} onChange={id => navigate(legislativePath(id))} />{view === 'overview' && <div className="legislative-consultation-period" role="group" aria-labelledby="legislative-period-scope"><h2 id="legislative-period-scope" className="sr-only">Período de propostas e presenças</h2><Filters key={`${cityId}-period`} params={params} update={update} data={data} filters={filters} periodOnly /></div>}</div>
        <div className="legislative-heading-title"><div><small>Câmara Municipal{city?.name ? ` de ${city.name}` : ''}</small><h1>{view === 'parliamentarian' ? 'Ficha parlamentar' : view === 'matter' ? title : view === 'session' ? 'Sessão da Câmara' : view === 'matters' ? 'Propostas' : view === 'recurrences' ? 'No seu bairro' : title}</h1></div></div>
        {view === 'overview' && ready && <RadarLede data={data} sessions={sessionsData} city={city} />}
        {view === 'overview' && <div className="legislative-proposals-controls" role="group" aria-labelledby="legislative-proposals-scope"><h2 id="legislative-proposals-scope" className="sr-only">Buscar e filtrar propostas</h2><Filters key={`${cityId}-proposals`} params={params} update={update} data={data} filters={filters} presentation={presentation} overview hidePeriod /></div>}
      </div>
      {view === 'overview' && <LegislativeSalaryClock key={cityId} cityId={cityId} />}
    </header>}
      navigation={nav.map(([suffix, label, Icon]) => <NavLink key={suffix} to={base + suffix} end={suffix === ''}><Icon size={18} aria-hidden="true" /><span>{label}</span></NavLink>)}>
    {data?.source?.stale && <p className="legislative-inline-warning" role="status">Atualização pendente · exibindo o último acervo conferido.</p>}
    {['matter', 'session'].includes(view) && <Link className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-brand" to={base + (view === 'matter' ? '/materias' : '/sessoes')}><ArrowLeft size={16} />{view === 'matter' ? 'Matérias' : 'Sessões'}</Link>}
    {['matters', 'sessions', 'recurrences', 'parliamentarian'].includes(view) && <Filters key={`${cityId}-${view}`} params={params} update={update} data={data} filters={filters} simple={['sessions', 'recurrences', 'parliamentarian'].includes(view)} territory={view === 'recurrences'} presentation={presentation} profile={view === 'parliamentarian'} />}
    {view === 'directory' && !ready && <Filters key={`${cityId}-directory-period`} params={params} update={update} data={data} filters={filters} periodOnly />}
    {invalidPeriod ? <p role="alert" className="legislative-notice">A data final precisa ser igual ou posterior à inicial.</p> : <LegislativeState query={query} onRetry={() => setRevision(value => value + 1)} />}
    {ready && <>
      {view === 'overview' && <LegislativeOverview data={data} cityId={cityId} filters={filters} presentation={presentation} sessions={sessionsData} />}
      {view === 'matters' && <><div className="legislative-section-heading legislative-results-heading"><h2>{new Intl.NumberFormat('pt-BR').format(data.total)} {data.total === 1 ? 'proposta' : 'propostas'}</h2><div className="legislative-group-chips" role="group" aria-label="Filtrar por grupo"><button type="button" aria-pressed={!filters.group} onClick={() => update({ grupo: null })}>Todas</button>{Object.entries(LEGISLATIVE_GROUPS).map(([key, label]) => <button type="button" key={key} data-group={key} aria-pressed={filters.group === key} onClick={() => update({ grupo: filters.group === key ? null : key })}><i aria-hidden="true" />{label}</button>)}</div></div><LegislativeMatterList matters={data.matters} cityId={cityId} layout={presentation.layout} grouped />{!data.total && <p className="legislative-notice">Nenhuma matéria encontrada neste filtro.</p>}<LegislativePagination page={data.page} total={data.total} onChange={page => update({ pagina: page })} /></>}
      {view === 'parliamentarian' && <LegislativeParliamentarian data={data} cityId={cityId} filters={filters} presentation={presentation} />}
      {view === 'directory' && <Directory data={data} cityId={cityId} filters={filters} params={params} update={update} presentation={presentation}
        periodControl={<Filters key={`${cityId}-directory-period`} params={params} update={update} data={data} filters={filters} periodOnly />} />}
      {view === 'matter' && <MatterDetail data={data} cityId={cityId} />}
      {view === 'session' && <SessionDetail data={data} cityId={cityId} />}
      {view === 'sessions' && <LegislativeSessions data={data} cityId={cityId} layout={presentation.layout} onPage={page => update({ pagina: page })} filters={filters} onPeriodChange={update} />}
      {view === 'recurrences' && <LegislativeRecurrences data={data} cityId={cityId} layout={presentation.layout} filters={filters} />}
    </>}
    <LegislativePageInfo cityId={cityId} source={data?.source} correction={ready ? <CorrectionForm cityId={cityId} matterId={view === 'matter' ? Number(matterId) : null} context={`Camara ${cityId} / ${view} / ${parliamentarianId || matterId || sessionId || ''}`} /> : null} />
    </LegislativeWorkspace>
  </main>;
}

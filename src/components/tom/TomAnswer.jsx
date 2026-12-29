import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Copy, Flag, MapPin, MoreHorizontal, ThumbsUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogDescription, DialogTitle, DialogTrigger, FormDialogContent } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import TomMascot from '@/components/mascot/TomMascot';
import TomSessionReply from '@/components/tom/TomSessionReply';
import { TOM_CITY, TOM_TOPIC_LABELS, requestTom, requestTomSessionVotes } from '@/lib/tomPilot';
import { sessionVoteSelection } from '../../../supabase/functions/_shared/tomLegislative.js';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Recife' });
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const moneyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const cityName = `${TOM_CITY.name} · ${TOM_CITY.uf}`;
const displayDate = (value) => {
  if (!value) return '';
  const date = new Date(value.length === 10 ? `${value}T12:00:00-03:00` : value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
};

export const periodLabel = ({ from, to } = {}) => from && to ? `${displayDate(from)} a ${displayDate(to)}`
  : from ? `A partir de ${displayDate(from)}` : to ? `Até ${displayDate(to)}` : 'Todo o período';

function EvidenceCard({ item }) {
  const facts = [
    item.status && ['Situação', item.status],
    item.category && ['Categoria', item.category],
    displayDate(item.date) && ['Cadastro', displayDate(item.date)],
    displayDate(item.updatedAt) && ['Atualização', displayDate(item.updatedAt)],
    displayDate(item.startedAt) && ['Início real', displayDate(item.startedAt)],
    displayDate(item.endedAt) && ['Término', displayDate(item.endedAt)],
    displayDate(item.resolvedAt) && ['Resolução', displayDate(item.resolvedAt)],
    displayDate(item.deadline) && ['Prazo cadastrado', displayDate(item.deadline)],
    item.value != null && Number.isFinite(Number(item.value)) && ['Valor cadastrado', moneyFormat.format(item.value)],
    item.progress != null && Number.isFinite(Number(item.progress)) && ['Execução informada', `${item.progress}%`],
  ].filter(Boolean);
  return (
    <li className="tom-source">
      <p className="tom-source-type">{item.label} · Trombone Cidadão</p>
      <Link to={item.href} className="tom-source-link">{item.title} <ArrowUpRight size={16} aria-hidden="true" /></Link>
      {facts.length > 0 && <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
    </li>
  );
}

function AnswerScope({ answer }) {
  const date = displayDate(answer.retrievedAt);
  const dateBasis = answer.period?.basis || 'cadastro';
  const text = [cityName, answer.neighborhood, answer.period && (answer.period.from || answer.period.to ? `${periodLabel(answer.period)} · ${dateBasis}` : 'Todo o período'), date && `Consulta em ${date}`].filter(Boolean);
  return <p className="tom-metadata"><MapPin size={15} aria-hidden="true" /> <span>{text.join(' · ')}</span></p>;
}

function SourcesDetails({ answer, items, label, criteria, children }) {
  return <details className="tom-evidence tom-answer-sources">
    <summary><BookOpen size={15} aria-hidden="true" /> <span>{label}</span> <ChevronDown size={15} aria-hidden="true" /></summary>
    {answer.kind === 'search' && <AnswerScope answer={answer} />}
    {criteria && <p className="tom-limitation">{criteria}</p>}
    {items.length > 0 && <ul aria-label="Registros consultados" className="tom-sources">{items.map(item => <EvidenceCard key={`${item.topic}:${item.id}`} item={item} />)}</ul>}
    {children}
  </details>;
}

function lightingPeriodLabel({ from, to } = {}) {
  const start = displayDate(from);
  const end = displayDate(to);
  if (!start) return end ? `até ${end}` : '';
  if (!end) return `desde ${start}`;
  const [year, month] = from.split('-').map(Number);
  if (from.endsWith('-01') && to === new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)) {
    return `em ${monthFormat.format(new Date(`${from}T12:00:00Z`))}`;
  }
  return from === to ? `em ${start}` : `de ${start} a ${end}`;
}

function LightingReply({ answer, items, resultSet, mapAction }) {
  const { identifiedPoles, openReports, unlinkedReports } = answer.lighting;
  const period = lightingPeriodLabel(answer.period);
  const area = answer.neighborhood || answer.scope?.term;
  const place = area ? `no bairro ${area}` : 'em Floresta';
  const poleCount = `${number.format(identifiedPoles)} ${identifiedPoles === 1 ? 'poste identificado' : 'postes identificados'}`;
  const reportCount = `${number.format(openReports)} ${openReports === 1 ? 'bronca aberta' : 'broncas abertas'}`;
  const unlinkedCount = `${number.format(unlinkedReports)} sem poste vinculado`;
  let headline;
  if (period) {
    const singular = openReports === 1;
    headline = openReports === 0
      ? <>Nenhuma bronca de lâmpada apagada registrada <strong>{period}</strong> consta aberta {place}.</>
      : <><strong>{number.format(openReports)} {singular ? 'bronca' : 'broncas'}</strong> de lâmpada apagada {singular ? 'registrada' : 'registradas'} <strong>{period}</strong> {singular ? 'continua aberta' : 'continuam abertas'} {place}.</>;
  } else if (openReports === 0) {
    headline = <>O portal não encontrou broncas abertas por lâmpada apagada {place}.</>;
  } else if (identifiedPoles === 0) {
    headline = <>O portal tem <strong>{reportCount}</strong> por lâmpada apagada {place}, sem postes identificados nesses registros.</>;
  } else {
    const poles = `${number.format(identifiedPoles)} ${identifiedPoles === 1 ? 'poste' : 'postes'}`;
    headline = <><strong>{poles}</strong> {identifiedPoles === 1 ? 'tem' : 'têm'} bronca aberta por lâmpada apagada {place}.</>;
  }
  const countDetail = identifiedPoles > 0 ? (period ? poleCount : `${number.format(openReports)} ${openReports === 1 ? 'bronca' : 'broncas'}`) : '';
  const needsUnlinked = unlinkedReports > 0 && (Boolean(period) || identifiedPoles > 0);
  return <div className="tom-answer tom-answer-lighting">
    <p className="tom-summary">{headline}</p>
    {(countDetail || needsUnlinked) && <p className="tom-session-highlight">
      {countDetail && <strong>{countDetail}</strong>}
      {countDetail && needsUnlinked && ' · '}
      {needsUnlinked && <span>{unlinkedCount}</span>}
    </p>}
    <SourcesDetails answer={{ ...answer, neighborhood: area }} items={items} label="Fontes e critérios" criteria={answer.limitation}>
      {(resultSet || mapAction) && <div className="tom-actions">
        {resultSet && <ResultDialog resultSet={resultSet} />}
        {mapAction && <Link to={mapAction.to} className="tom-session-document">Abrir mapa de broncas <ArrowUpRight size={14} aria-hidden="true" /></Link>}
      </div>}
    </SourcesDetails>
  </div>;
}

function ResultsPage({ resultSet }) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const list = useRef(null);
  useEffect(() => {
    const request = new AbortController();
    setData(null);
    setError('');
    if (list.current) list.current.scrollTop = 0;
    requestTom({ action: 'results', resultSet, page }, request.signal).then(
      value => { if (!request.signal.aborted) setData(value); },
      failure => { if (!request.signal.aborted) setError(failure.message || 'Não foi possível abrir os resultados.'); },
    );
    return () => request.abort();
  }, [resultSet, page, attempt]);

  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return <>
    <div ref={list} className="tom-result-list" aria-busy={!data && !error}>
      {error ? <p role="alert">{error}</p>
        : data ? data.items.length ? <ul className="tom-sources">{data.items.map(item => <EvidenceCard key={item.id} item={item} />)}</ul>
          : <p role="status">{data.total ? 'Esta página ficou vazia após a atualização das fontes.' : 'Nenhum registro permanece neste recorte.'}</p>
          : <p role="status">Carregando resultados…</p>}
    </div>
    <div className="tom-result-pagination">
      {error ? <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</Button> :
        <>
          <Button type="button" variant="outline" aria-disabled={page === 1 || !data} onClick={() => { if (data && page > 1) setPage(page - 1); }}>Anterior</Button>
          <span role="status">{data && (page <= lastPage ? `Página ${page} de ${lastPage}` : `${lastPage} páginas após a atualização`)}</span>
          <Button type="button" variant="outline" aria-disabled={!data || page >= lastPage} onClick={() => { if (data && page < lastPage) setPage(page + 1); }}>Próxima</Button>
        </>}
    </div>
  </>;
}

function ResultDialog({ resultSet, multiple }) {
  const [open, setOpen] = useState(false);
  const topic = TOM_TOPIC_LABELS[resultSet.topic];
  const label = multiple ? `Ver ${topic.toLowerCase()}` : `Ver ${number.format(resultSet.total)} resultados`;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" className="tom-main-action">{label} <ArrowRight size={16} aria-hidden="true" /></Button>
    </DialogTrigger>
    <FormDialogContent className="tom-results-dialog sm:max-w-2xl" hideClose>
      <div className="tom-result-heading">
        <div>
          <DialogTitle>{topic} no recorte</DialogTitle>
          <DialogDescription>{[resultSet.sourceLabel, cityName, resultSet.neighborhood, resultSet.categoryLabel, resultSet.statusLabel, periodLabel(resultSet), resultSet.basis].filter(Boolean).join(' · ')}</DialogDescription>
          {resultSet.sourceLabel && <p className="tom-metadata">Registros públicos aprovados, com duplicados excluídos.</p>}
        </div>
        <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Fechar resultados" className="tom-icon-button"><X size={18} aria-hidden="true" /></Button></DialogClose>
      </div>
      {open && <ResultsPage resultSet={resultSet} />}
    </FormDialogContent>
  </Dialog>;
}

export default function TomAnswer({ exchange, onRetry, retryLabel = 'Tentar novamente', recoveryMessage }) {
  const { answer: original } = exchange;
  const actions = original.actions || [];
  const sessionRoute = /^\/camara\/64\/sessoes\/([1-9]\d*)$/;
  const sessionAction = actions.find(action => sessionRoute.test(action.to));
  const selection = !original.sessionVotes?.date && original.kind === 'platform' ? sessionVoteSelection(exchange.question) : null;
  const sessionPath = selection && sessionAction?.to.match(sessionRoute);
  const sessionId = Number(sessionPath?.[1]);
  const needsSession = Number.isSafeInteger(sessionId);
  const [details, setDetails] = useState(null);
  const [notice, setNotice] = useState('');
  const [voted, setVoted] = useState(false);
  const [sending, setSending] = useState(false);
  const loadingVotes = needsSession && !details;
  const answer = details?.value ? { ...original, ...details.value, limitation: details.value.limitation } : original;
  const items = answer.items || [];
  const sessionVotes = answer.sessionVotes;
  const compactSession = !loadingVotes && sessionVotes?.items.length > 0;
  const voteSources = (sessionVotes?.items || []).filter(item => item.href);
  const resultSets = answer.resultSets || [];
  const expandable = resultSets.filter(set => set.total > items.filter(item => item.topic === set.topic).length);
  const hasLighting = Boolean(answer.lighting);
  const stats = answer.counts?.length > 1 ? answer.counts.map(({ topic, total }) => [TOM_TOPIC_LABELS[topic], total]) : [];
  const summary = needsSession && !sessionVotes ? answer.summary.replace(/\bPLO\b/g, 'Projeto de Lei Ordinária') : answer.summary;
  const headline = recoveryMessage || sessionVotes?.intro || (needsSession ? summary : answer.headline) || summary;
  const primary = actions[0] || (!expandable.length && items.length === 1 ? { to: items[0].href, label: 'Abrir ficha' } : null);
  const sourceCriteria = answer.kind === 'search' && items.length > 0 && !answer.retryable && !/indispon[íi]vel/i.test(answer.limitation || '') ? answer.limitation : null;

  useEffect(() => {
    if (!needsSession) return undefined;
    const controller = new AbortController();
    requestTomSessionVotes(sessionId, selection, controller.signal).then(
      value => { if (!controller.signal.aborted) setDetails({ value }); },
      () => { if (!controller.signal.aborted) setDetails({ unavailable: true }); },
    );
    return () => controller.abort();
  }, [needsSession, sessionId, selection]);

  async function vote() {
    setSending(true);
    try {
      await requestTom({ action: 'feedback', responseId: answer.id, vote: 'helpful' });
      setVoted(true);
      setNotice('Avaliação registrada.');
    } catch {
      setNotice('Não foi possível registrar a avaliação.');
    } finally {
      setSending(false);
    }
  }

  async function copyAnswer() {
    const voteLinks = voteSources.flatMap(item => [[item.href, item.label], ...(item.documentHref ? [[item.documentHref, 'PDF de ' + item.label]] : [])]);
    const links = [...new Map([...items.map(item => [item.href, item.title]), ...voteLinks, ...actions.map(action => [action.to, action.label])])]
      .map(([href, label]) => `${label} — ${new URL(href, window.location.origin)}`);
    const ranking = (answer.ranking || []).map(({ label, value }) => `${label} — ${value}`);
    const text = [cityName, answer.neighborhood, periodLabel(answer.period), summary, ...ranking, answer.guidance, answer.limitation, ...links].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(text); setNotice('Resposta copiada.'); }
    catch { setNotice('Não foi possível copiar. Você pode selecionar o texto da resposta.'); }
  }

  const contactState = subject => ({ tomFeedback: { subject, reference: answer.id, sources: [...items, ...voteSources].map(item => item.href) } });
  const sourceLabel = answer.kind === 'report' ? 'Broncas parecidas' : 'Fontes';
  const isStatusBreakdown = answer.reportInsight && answer.scope?.dimension === 'status';
  const RankList = isStatusBreakdown ? 'ul' : 'ol';
  let position = 0;
  return <article className="tom-exchange">
    <p className="tom-question">{exchange.question}</p>
    <div className="tom-reply">
      <TomMascot size={30} mood="neutral" />
      <div className="tom-reply-content" data-compact={Boolean(compactSession || hasLighting || answer.reportInsight)}>
        <div className="tom-author">
          <h3>Tom</h3>
          {!loadingVotes && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="tom-answer-menu" aria-label="Opções da resposta"><MoreHorizontal size={17} aria-hidden="true" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="tom-answer-menu-content">
              <DropdownMenuItem onSelect={copyAnswer}><Copy size={15} aria-hidden="true" /> Copiar resposta</DropdownMenuItem>
              <DropdownMenuItem onSelect={vote} disabled={sending || voted}><ThumbsUp size={15} aria-hidden="true" /> {voted ? 'Marcada como útil' : 'Marcar como útil'}</DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/contato" state={contactState('Erro em resposta do Tom')}><Flag size={15} aria-hidden="true" /> Reportar erro</Link></DropdownMenuItem>
              {(items.length > 0 || voteSources.length > 0) && <DropdownMenuItem asChild><Link to="/contato" state={contactState('Correção de fonte do Tom')}><BookOpen size={15} aria-hidden="true" /> Corrigir fonte</Link></DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>}
        </div>
        {compactSession ? <TomSessionReply votes={sessionVotes} sessionAction={sessionAction} limitation={answer.limitation} /> :
          hasLighting ? <LightingReply answer={answer} items={items} resultSet={expandable.find(set => set.topic === 'broncas')} mapAction={actions.find(action => action.to === '/mapa')} /> :
          <div className="tom-answer">
            {loadingVotes ? <p className="tom-summary" role="status">Consultando o assunto dos projetos…</p> : <>
              <p className="tom-summary">{headline}</p>
              {details?.unavailable && <p className="tom-limitation">Consulte a ficha da sessão para conferir o assunto das matérias.</p>}
              {answer.kind === 'search' && (answer.period?.from || answer.period?.to) && <p className="tom-metadata">{periodLabel(answer.period)} · {answer.period.basis || 'cadastro'}</p>}
              {stats.length > 0 && <dl className="tom-stats">{stats.map(([label, total]) => <div key={label}><dt>{label}</dt><dd>{number.format(total)}</dd></div>)}</dl>}
              {!needsSession && !sessionVotes && answer.ranking?.length > 0 && <RankList className="tom-ranking"
                data-report-insight={Boolean(answer.reportInsight)} data-status-breakdown={Boolean(isStatusBreakdown)}>
                {answer.ranking.map(({ label, href, value }, index) => {
                  if (!answer.reportInsight || value !== answer.ranking[index - 1]?.value) position = index + 1;
                  return <li key={href || label}>
                    {!isStatusBreakdown && <span className="tom-rank-index" aria-hidden="true">{position}</span>}
                    {href ? <Link to={href}>{label}</Link> : <span>{label}</span>}
                    <strong>{value}</strong>
                  </li>;
                })}
              </RankList>}
              {answer.guidance && <p className="tom-guidance">{answer.guidance}</p>}
              {answer.category && <p className="tom-guidance">Categoria sugerida: <strong>{answer.category}</strong></p>}
              {answer.reportInsight && answer.limitation && <p className="tom-limitation">{answer.limitation}</p>}
              {(expandable.length > 0 || primary || onRetry) && <div className="tom-actions">
                {expandable.map(set => <ResultDialog key={set.topic} resultSet={set} multiple={expandable.length > 1} />)}
                {primary && <Button asChild variant={expandable.length ? 'outline' : 'default'} className="tom-main-action">
                  {primary.external ? <a href={primary.to} target="_blank" rel="noreferrer">{primary.label} <ArrowUpRight size={16} aria-hidden="true" /></a>
                    : <Link to={primary.to}>{answer.kind === 'report' ? 'Registrar bronca' : primary.label} <ArrowRight size={16} aria-hidden="true" /></Link>}
                </Button>}
                {!sessionVotes && actions.slice(1).map(action => <Link key={action.to} to={action.to} className="tom-secondary-action">{action.label}</Link>)}
                {onRetry && <Button type="button" variant="outline" onClick={onRetry}>{retryLabel}</Button>}
              </div>}
              {items.length > 0 && <SourcesDetails answer={answer} items={items} label={`${sourceLabel} (${number.format(items.length)})`} criteria={sourceCriteria} />}
              {answer.limitation && !sourceCriteria && !answer.reportInsight && <p className="tom-limitation">{answer.limitation}</p>}
            </>}
          </div>}
        {notice && <p role="status" className="tom-limitation">{notice}</p>}
      </div>
    </div>
  </article>;
}

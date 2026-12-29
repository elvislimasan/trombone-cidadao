import React, { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUp, History, MapPin, Plus, SlidersHorizontal, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TomMascot from '@/components/mascot/TomMascot';
import TomAnswer, { periodLabel } from '@/components/tom/TomAnswer';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { TOM_CITY, TOM_PATH, TOM_PROMPTS, TOM_TOPIC_LABELS, requestTom } from '@/lib/tomPilot';
import { lightingPeriodRequest, scopeFrom } from '../../supabase/functions/_shared/tomGemini.js';
import './tom-page.css';

const emptyFilters = { topic: 'todos', from: '', to: '', context: null };
const firstPrompts = [
  { topic: 'broncas', question: 'Quais bairros têm mais broncas?' },
  { topic: 'broncas', question: 'Quantos postes apagados há na cidade?' },
  { topic: 'guia', question: 'O que foi votado na última sessão da Câmara?' },
  TOM_PROMPTS[3],
];
const threadId = exchange => exchange.thread || exchange.answer.id;
const conversationScope = exchange => exchange?.answer.scope ?? (exchange ? scopeFrom({ question: exchange.question, topic: exchange.topic || 'todos' }, exchange.answer) : null);
const savedFilters = exchange => exchange?.filters || { ...emptyFilters, topic: exchange?.topic || 'todos' };
const nextFrameFocus = element => requestAnimationFrame(() => element()?.focus({ preventScroll: true }));

function restoreSession(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
    const exchanges = Array.isArray(saved) ? saved : saved?.exchanges;
    return {
      exchanges: Array.isArray(exchanges) ? exchanges.filter(exchange => typeof exchange?.answer?.id === 'string' && typeof exchange.question === 'string') : [],
      entries: saved?.entries && typeof saved.entries === 'object' ? saved.entries : {},
    };
  } catch {
    return { exchanges: [], entries: {} };
  }
}

function starterPrompts(topic, context) {
  if (context) return [
    { topic, question: 'Qual é a situação registrada?' },
    ...(topic === 'obras' ? [{ topic, question: 'Qual é o prazo cadastrado?' }, { topic, question: 'Qual é o valor cadastrado?' }] : []),
  ];
  if (topic === 'todos') return firstPrompts;
  if (topic === 'peticoes') return [{ topic, question: 'Quantas petições abertas existem?' }, { topic, question: 'Como assinar um abaixo-assinado?' }];
  return [...new Map([...firstPrompts, ...TOM_PROMPTS].filter(prompt => prompt.topic === topic).map(prompt => [prompt.question, prompt])).values()];
}

function continuations(exchange, hasDateFilter) {
  if (!exchange) return [];
  if (exchange.answer.capabilities) return exchange.answer.suggestions || [];
  if (exchange.answer.kind !== 'search' || exchange.answer.retryable) return [];
  const scope = exchange.answer.scope;
  if (scope?.tool === 'reportInsights') {
    const period = !hasDateFilter && !/mês passado/i.test(exchange.question) && 'E no mês passado?';
    const next = scope.dimension === 'neighborhood' ? 'E por categoria?'
      : scope.dimension === 'category' ? 'E por situação?' : 'E por bairro?';
    return [period, next, !period && (!scope.status && scope.dimension === 'neighborhood' ? 'Só as abertas' : 'E no Centro?')].filter(Boolean);
  }
  if (scope?.topic === 'obras' && !/antig[ao]|inicio real/i.test(exchange.question)) return ['Qual delas é a mais antiga?'];
  if (scope?.topic === 'peticoes' && exchange.answer.counts?.some(count => count.total > 0)) return ['Qual delas tem mais assinaturas?'];
  if (!['broncas', 'lighting'].includes(scope?.topic) && scope?.tool !== 'lightingRank') return [];
  return [
    scope?.term?.toLowerCase() === 'centro' ? 'E no DNER?' : scope?.tool !== 'lightingRank' && 'E no Centro?',
    !hasDateFilter && !/mês passado/i.test(exchange.question) && 'E no mês passado?',
  ].filter(Boolean);
}

function TomWorkspace({ entry, historyKey, entryKey }) {
  const [saved] = useState(() => restoreSession(historyKey));
  const [history, setHistory] = useState(saved.exchanges);
  const activeEntries = useRef(saved.entries);
  const resumed = typeof saved.entries[entryKey] === 'string' ? saved.entries[entryKey] : '';
  const [outsidePilot, setOutsidePilot] = useState(Boolean(!resumed && entry.cityId && String(entry.cityId) !== TOM_CITY.id));
  const initialEntry = Boolean(!resumed && (entry.question || entry.context || entry.topic || outsidePilot));
  const [thread, setThread] = useState(() => resumed || (!initialEntry && history.length ? threadId(history[0]) : crypto.randomUUID()));
  const [filterEdits, setFilterEdits] = useState(() => initialEntry ? {
    [thread]: { ...emptyFilters, topic: outsidePilot ? 'todos' : entry.context?.topic || entry.topic || 'todos', context: outsidePilot ? null : entry.context || null },
  } : {});
  const [panel, setPanel] = useState(null);
  const [question, setQuestion] = useState(resumed ? '' : entry.question || '');
  const [inFlight, setInFlight] = useState('');
  const [failure, setFailure] = useState(null);
  const [dateError, setDateError] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const transcript = useRef(null);
  const questionInput = useRef(null);
  const dateInput = useRef(null);
  const panelTitle = useRef(null);
  const filterButton = useRef(null);
  const panelTrigger = useRef(null);
  const request = useRef(null);
  const messages = history.filter(exchange => threadId(exchange) === thread).reverse();
  const latest = messages.at(-1);
  const filters = filterEdits[thread] || savedFilters(latest);
  const { topic, from, to, context } = filters;
  const threads = [...new Set(history.map(threadId))].map(id => history.find(exchange => threadId(exchange) === id));
  const pending = Boolean(inFlight);
  const showStarters = !messages.length && !pending;
  const followups = continuations(latest, Boolean(from || to));
  const recentAnswer = messages.findLast(exchange => exchange.answer.kind !== 'clarify');
  const recoverPeriod = latest?.answer.kind === 'clarify' && recentAnswer?.answer.lighting && lightingPeriodRequest({
    question: latest.question, topic: latest.topic, context, from, to, previousScope: conversationScope(recentAnswer),
  });

  useEffect(() => {
    const box = transcript.current;
    if (!box || panel) return;
    const last = box.querySelector('.tom-exchange:last-of-type');
    box.scrollTop = inFlight ? box.scrollHeight : Math.max(0, (last?.offsetTop || 0) - 12);
  }, [latest?.answer.id, inFlight, thread, panel]);

  useEffect(() => {
    if (panel) panelTitle.current?.focus();
  }, [panel]);

  useEffect(() => () => request.current?.abort(), []);
  function editFilters(patch) {
    setFilterEdits(edits => ({ ...edits, [thread]: { ...filters, ...patch } }));
    setDateError(false);
  }

  function closePanel(restoreFocus = true) {
    setPanel(null);
    setConfirmClear(false);
    if (restoreFocus) nextFrameFocus(() => panelTrigger.current?.isConnected ? panelTrigger.current : filterButton.current);
  }

  function togglePanel(next, trigger) {
    if (panel === next) {
      closePanel();
      return;
    }
    panelTrigger.current = trigger;
    setConfirmClear(false);
    setPanel(next);
  }

  function validDates() {
    if (!from || !to || from <= to) return true;
    setDateError(true);
    setPanel('filters');
    nextFrameFocus(() => dateInput.current);
    return false;
  }

  function persistSession(value, currentThread) {
    activeEntries.current = Object.fromEntries([[entryKey, currentThread], ...Object.entries(activeEntries.current).filter(([key]) => key !== entryKey)].slice(0, 20));
    try {
      const safe = value.filter(exchange => !['report', 'emergency'].includes(exchange.answer.kind));
      sessionStorage.setItem(historyKey, JSON.stringify({ exchanges: safe, entries: activeEntries.current }));
    } catch {
      // A conversation remains usable if browser storage is unavailable.
    }
  }

  async function run(text, nextTopic = topic, replaceAnswerId) {
    const value = text.trim();
    if (!value || request.current || !validDates()) return;
    const controller = new AbortController();
    request.current = controller;
    closePanel(false);
    setInFlight(value);
    setQuestion('');
    setFailure(null);
    try {
      const last = messages.findLast(exchange => exchange.answer.id !== replaceAnswerId && (exchange.answer.scope || exchange.answer.kind !== 'clarify'));
      let previousScope = conversationScope(last);
      if (previousScope && last?.filters && (from !== last.filters.from || to !== last.filters.to)) {
        previousScope = { ...previousScope, from: '', to: '', basis: undefined };
      }
      const answer = await requestTom({ cityId: TOM_CITY.id, question: value, topic: nextTopic, from, to, context, previousScope }, controller.signal);
      if (controller.signal.aborted) return;
      const updated = [{ thread, question: value, answer, topic: nextTopic, filters }, ...history.filter(exchange => exchange.answer.id !== replaceAnswerId)].slice(0, 20);
      setHistory(updated);
      persistSession(updated, thread);
    } catch (error) {
      if (!controller.signal.aborted) {
        setQuestion(value);
        setFailure({ message: error.message || 'Não foi possível consultar o Tom.', text: value, topic: nextTopic, replaceAnswerId });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setInFlight('');
      }
    }
  }

  // Each navigation entry mounts a fresh workspace with its own initial question.
  const initial = useRef({ question: resumed || outsidePilot ? '' : entry.question, run });
  useEffect(() => {
    const { question: firstQuestion, run: submit } = initial.current;
    if (!firstQuestion) return;
    const timer = setTimeout(() => submit(firstQuestion), 0);
    return () => clearTimeout(timer);
  }, []);

  function stop() {
    request.current?.abort();
    request.current = null;
    setQuestion(inFlight);
    setInFlight('');
    nextFrameFocus(() => questionInput.current);
  }

  function switchThread(id, exchanges = history) {
    closePanel(false);
    persistSession(exchanges, id);
    setThread(id);
    setOutsidePilot(false);
    setQuestion('');
    setFailure(null);
    setDateError(false);
    nextFrameFocus(() => questionInput.current);
  }

  function clearHistory() {
    setHistory([]);
    setFilterEdits({});
    activeEntries.current = {};
    switchThread(crypto.randomUUID(), []);
  }

  return <div className="page-shell-fluid tom-workspace">
    <Helmet><title>Tom — Inteligência Cidadã | Trombone Cidadão</title><meta name="robots" content="noindex, nofollow" /></Helmet>
    <header className="tom-heading">
      <div className="tom-identity">
        <TomMascot size={42} mood="investigate" />
        <div><h1>Tom <span>Inteligência Cidadã</span></h1><p><MapPin size={14} aria-hidden="true" /> {TOM_CITY.name} · {TOM_CITY.uf}</p></div>
      </div>
      <div className="tom-controls">
        <button ref={filterButton} type="button" className="tom-icon-button" aria-label="Filtros da consulta" title="Filtros da consulta" aria-expanded={panel === 'filters'} onClick={event => togglePanel('filters', event.currentTarget)}><SlidersHorizontal size={19} aria-hidden="true" /></button>
        <button type="button" className="tom-icon-button" aria-label="Histórico de conversas" title="Histórico de conversas" aria-expanded={panel === 'history'} onClick={event => togglePanel('history', event.currentTarget)}><History size={19} aria-hidden="true" /></button>
        <button type="button" className="tom-new-chat" aria-label="Nova conversa" title="Nova conversa" disabled={pending} onClick={() => switchThread(crypto.randomUUID())}><Plus size={19} aria-hidden="true" /><span>Nova conversa</span></button>
      </div>
    </header>
    <div className="tom-layout">
      {panel && <aside className="tom-sidebar" aria-label="Opções da conversa" onKeyDown={event => { if (event.key === 'Escape') closePanel(); }}>
        <div className="tom-panel-heading">
          <h2 ref={panelTitle} tabIndex={-1} key={panel}>{panel === 'filters' ? 'Filtros da consulta' : 'Histórico desta aba'}</h2>
          <button type="button" className="tom-icon-button" aria-label="Voltar à conversa" title="Voltar à conversa" onClick={() => closePanel()}><X size={18} aria-hidden="true" /></button>
        </div>
        {panel === 'filters' ? <div className="tom-filters">
          <label htmlFor="tom-topic">Tema</label>
          <select id="tom-topic" name="topic" value={topic} disabled={pending} onChange={event => editFilters({ topic: event.target.value, context: null })}>
            {Object.entries(TOM_TOPIC_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <fieldset disabled={pending || Boolean(context)}>
            <legend>Período de cadastro</legend>
            <div className="tom-dates">
              <label>De<input ref={dateInput} id="tom-from" name="from" type="date" value={from} max={to || undefined} aria-invalid={dateError || undefined} aria-describedby={dateError ? 'tom-date-error' : undefined} onChange={event => editFilters({ from: event.target.value })} /></label>
              <label>Até<input id="tom-to" name="to" type="date" value={to} min={from || undefined} aria-invalid={dateError || undefined} aria-describedby={dateError ? 'tom-date-error' : undefined} onChange={event => editFilters({ to: event.target.value })} /></label>
            </div>
          </fieldset>
          {dateError && <p id="tom-date-error" role="alert">A data final deve ser igual ou posterior à inicial.</p>}
          <div className="tom-actions">
            <Button type="button" disabled={pending} onClick={() => { if (validDates()) closePanel(); }}>Aplicar filtros</Button>
            {(topic !== 'todos' || from || to || context) && <Button type="button" variant="ghost" disabled={pending} onClick={() => editFilters(emptyFilters)}>Limpar</Button>}
          </div>
        </div> : <div className="tom-history">
          {threads.length ? <>
            <ul>{threads.map(exchange => {
              const settings = savedFilters(exchange);
              const scope = [settings.topic !== 'todos' && TOM_TOPIC_LABELS[settings.topic], (settings.from || settings.to) && periodLabel(settings)].filter(Boolean).join(' · ');
              return <li key={threadId(exchange)}><button type="button" aria-current={threadId(exchange) === thread ? 'true' : undefined} disabled={pending} onClick={() => switchThread(threadId(exchange))}>
                <span>{exchange.question}</span>
                {scope && <small>{scope}</small>}
              </button></li>;
            })}</ul>
            {confirmClear ? <div className="tom-clear-confirm">
              <p role="status">Apagar o histórico desta aba?</p>
              <div className="tom-actions"><Button type="button" variant="destructive" onClick={clearHistory}>Apagar histórico</Button><Button type="button" variant="ghost" onClick={() => setConfirmClear(false)}>Cancelar</Button></div>
            </div> : <Button type="button" variant="ghost" className="tom-clear-history" disabled={pending} onClick={() => setConfirmClear(true)}>Limpar histórico</Button>}
          </> : <p>Nenhuma conversa nesta aba.</p>}
        </div>}
      </aside>}

      <section className="tom-conversation" aria-labelledby="tom-conversation-heading" data-empty={showStarters}>
        <h2 id="tom-conversation-heading" className="sr-only">Conversa com Tom</h2>
        {(outsidePilot || topic !== 'todos' || from || to || context) && <div className="tom-conversation-head">
          {outsidePilot && <p>As consultas do Tom cobrem Floresta · PE.</p>}
          {(topic !== 'todos' || from || to) && <button className="tom-scope" type="button" onClick={event => togglePanel('filters', event.currentTarget)}><SlidersHorizontal size={15} aria-hidden="true" />{[topic !== 'todos' && TOM_TOPIC_LABELS[topic], (from || to) && periodLabel({ from, to })].filter(Boolean).join(' · ')}</button>}
          {context && <div className="tom-context"><span>{context.topic === 'obras' ? 'Obra aberta' : 'Bronca aberta'}</span><button type="button" disabled={pending} onClick={() => editFilters({ context: null })}>Remover contexto</button></div>}
        </div>}
        <div ref={transcript} className="tom-body" role="log" aria-label="Mensagens da conversa" aria-live="polite">
          {messages.map(exchange => {
            const recovery = exchange === latest && recoverPeriod;
            const onRetry = !pending && exchange === latest && (exchange.answer.retryable || recovery)
              ? () => run(exchange.question, exchange.topic, exchange.answer.id) : undefined;
            return <TomAnswer key={exchange.answer.id} exchange={exchange} onRetry={onRetry}
              retryLabel={recovery ? 'Consultar esse período' : undefined}
              recoveryMessage={recovery ? 'Posso consultar as broncas de iluminação desse período que continuam abertas.' : undefined} />;
          })}
          {inFlight && <article className="tom-exchange">
            <p className="tom-question">{inFlight}</p>
            <div className="tom-reply">
              <TomMascot size={30} mood="investigate" />
              <div className="tom-reply-content">
                <div className="tom-author"><h3>Tom</h3></div>
                <p role="status" className="tom-answer tom-loading">Consultando as fontes…</p>
              </div>
            </div>
          </article>}
          {showStarters && <div className="tom-starters">
            <h3>Perguntas sugeridas</h3>
            <div>{starterPrompts(topic, context).map(prompt => (
              <button key={prompt.question} type="button" onClick={() => run(prompt.question, prompt.topic)}>{prompt.question}<ArrowRight size={16} aria-hidden="true" /></button>
            ))}</div>
          </div>}
          {!pending && followups.length > 0 && <div className="tom-followups tom-shortcuts" aria-label="Continue a consulta">{followups.map(text => <button key={text} type="button" onClick={() => run(text)}>{text}<ArrowRight size={14} aria-hidden="true" /></button>)}</div>}
        </div>
        <form className="tom-composer" onSubmit={event => { event.preventDefault(); run(question); }}>
          <label htmlFor="tom-question" className="sr-only">Sua pergunta</label>
          <textarea ref={questionInput} id="tom-question" name="question" autoComplete="off" required rows={1} maxLength={400} placeholder="Pergunte sobre Floresta…" value={question} readOnly={pending} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }} onChange={event => { setQuestion(event.target.value); setFailure(null); }} aria-describedby={failure ? 'tom-error' : undefined} />
          {pending ? <Button key="cancel" type="button" variant="outline" aria-label="Cancelar consulta" title="Cancelar consulta" className="tom-send" onClick={event => { event.preventDefault(); stop(); }}><Square size={17} aria-hidden="true" /></Button>
            : <Button key="submit" type="submit" disabled={!question.trim()} aria-label="Enviar mensagem" title="Enviar mensagem" className="tom-send"><ArrowUp size={20} aria-hidden="true" /></Button>}
          {failure && <div className="tom-composer-status"><p id="tom-error" role="alert">{failure.message}</p><button type="button" onClick={() => run(failure.text, failure.topic, failure.replaceAnswerId)}>Tentar novamente</button></div>}
        </form>
      </section>
    </div>
  </div>;
}

export default function TomPage() {
  const location = useLocation();
  const { user } = useAuth();
  const historyKey = `tc_tom_history_${user?.id || 'guest'}`;
  return <TomWorkspace key={`${historyKey}:${location.key}`} entry={location.pathname === TOM_PATH ? location.state || {} : {}} historyKey={historyKey} entryKey={location.key} />;
}

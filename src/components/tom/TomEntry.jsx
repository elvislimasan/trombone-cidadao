import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ArrowUp, ArrowUpRight, ChevronDown, MessageCircle, Search } from 'lucide-react';
import { useTelaLarga } from '@/hooks/useTelaLarga';
import TomMascot from '@/components/mascot/TomMascot';
import { TOM_CITY, TOM_PATH, TOM_PROMPTS, tomEnabled } from '@/lib/tomPilot';

const frequentQuestions = [
  { id: 'acompanhar', question: 'Como acompanho uma bronca?', answer: 'Abra a bronca no mapa para consultar a situação e as atualizações. Se você fez um registro anônimo, use o link de acompanhamento que recebeu após o envio.', to: '/mapa', link: 'Abrir mapa de broncas' },
  { id: 'obras', question: 'Onde vejo o custo de uma obra?', answer: 'Na lista de obras públicas, escolha a obra e abra a ficha. Ela reúne os prazos, valores e documentos disponíveis para aquele registro.', to: '/obras-publicas', link: 'Consultar obras' },
  { id: 'postes', question: 'Como o Tom conta os postes?', answer: 'O Tom consulta broncas públicas de lâmpada apagada que estão pendentes ou em andamento. Cada poste identificado conta uma vez. A resposta também informa quantas broncas estão sem poste vinculado.', questionToAsk: 'Quantos postes apagados em Floresta?', link: 'Consultar a contagem atual' },
];

function TomFaq() {
  const wide = useTelaLarga();
  const [choice, setChoice] = useState(undefined);
  const active = choice === undefined ? (wide ? frequentQuestions[0].id : null) : choice;
  return <div className="home-tom-faq">
    <h3>Perguntas frequentes</h3>
    {frequentQuestions.map(item => <div className="home-tom-faq-row" key={item.id}>
      <h4><button type="button" aria-expanded={active === item.id} aria-controls={'tom-faq-' + item.id} onClick={() => setChoice(active === item.id ? null : item.id)}>{item.question}<ChevronDown aria-hidden="true" size={17} /></button></h4>
      <div hidden={active !== item.id} id={'tom-faq-' + item.id}>
        <p>{item.answer}</p>
        <Link to={item.to || TOM_PATH} state={item.questionToAsk ? {question: item.questionToAsk, cityId: TOM_CITY.id, topic: 'todos'} : undefined}>{item.link} <ArrowUpRight size={14} aria-hidden="true" /></Link>
      </div>
    </div>)}
  </div>;
}

export function TomHomeSearch({ className = '', withFaq = false }) {
  const [question, setQuestion] = useState('');
  const navigate = useNavigate();
  if (!tomEnabled) return null;
  const open = (value, topic) => navigate(TOM_PATH, { state: { question: value, cityId: TOM_CITY.id, topic } });
  return (
    <section aria-labelledby="tom-home-title" className={`grid gap-4 rounded-2xl border border-edge-subtle bg-surface-raised p-4 sm:p-5 xl:grid-cols-[minmax(15rem,0.55fr)_minmax(0,1fr)] xl:items-center xl:gap-8 ${withFaq ? 'home-tom-compact' : ''} ${className}`}>
      <div className="flex min-w-0 items-center gap-3">
        <TomMascot size={55} mood="investigate" />
        <div className="min-w-0">
          <h2 id="tom-home-title" className="text-lg font-extrabold text-content-primary sm:text-xl">Pergunte ao Tom</h2>
          <span className="block home-tom-place text-xs text-content-secondary">{TOM_CITY.name} · {TOM_CITY.uf}</span>
          <Link to={TOM_PATH} aria-label="Abrir assistente" className="home-tom-open inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-brand hover:underline"><span>Abrir assistente</span> <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </div>
      </div>
      <div className="min-w-0">
        <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={(event) => { event.preventDefault(); if (question.trim()) open(question.trim(), 'todos'); }}>
          <label className="sr-only" htmlFor="tom-home-question">Sua pergunta para o Tom</label>
          <input id="tom-home-question" name="question" autoComplete="off" required maxLength={400} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={withFaq ? "Pergunte sobre a cidade…" : "Ex. Quais obras estão em andamento?"} className="min-h-11 min-w-0 rounded-lg border border-edge-subtle bg-surface-base px-3 text-sm text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" />
          <button type="submit" aria-label="Perguntar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#A71D30] px-4 text-sm font-bold text-white hover:bg-[#8e1728] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><Search size={16} aria-hidden="true" /><span>Perguntar</span>{withFaq && <ArrowUp className="hidden home-tom-send" size={18} aria-hidden="true" />}</button>
        </form>
        {!withFaq && <div className="mt-1 flex flex-wrap gap-x-4">
          {TOM_PROMPTS.slice(1, 3).map((prompt) => <button key={prompt.question} type="button" onClick={() => open(prompt.question, prompt.topic)} className="min-h-10 text-left text-sm font-semibold text-content-secondary hover:text-brand hover:underline">{prompt.question}</button>)}
        </div>}
      </div>
      {withFaq && <TomFaq />}
    </section>
  );
}

function TomFloatingButton({ state }) {
  return createPortal(
    <Link to={TOM_PATH} state={state} aria-label="Pergunte ao Tom" title="Pergunte ao Tom"
      className="fixed right-4 z-[480] inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#A71D30] text-white shadow-lg hover:bg-[#8e1728] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:right-6"
      style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}>
      <MessageCircle size={19} aria-hidden="true" />
    </Link>,
    document.body,
  );
}

export function TomContextLink({ topic, id, cityId }) {
  if (!tomEnabled || String(cityId) !== TOM_CITY.id || !id) return null;
  return <TomFloatingButton state={{ context: { topic, id }, cityId: TOM_CITY.id }} />;
}

export function TomFloatingLink() {
  const { pathname } = useLocation();
  const topics = { '/feed': 'todos', '/mapa': 'broncas', '/obras-publicas': 'obras', '/abaixo-assinados': 'peticoes', '/camara': 'guia', '/noticias': 'todos' };
  const topic = pathname === '/' && Capacitor.isNativePlatform()
    ? 'todos'
    : topics[pathname] || (pathname.startsWith('/camara/') ? 'guia' : null);
  if (!tomEnabled || !topic) return null;
  const cityMatch = pathname.match(/^\/camara\/(\d+)(?:\/|$)/);
  return <TomFloatingButton state={{ topic, cityId: cityMatch?.[1] }} />;
}

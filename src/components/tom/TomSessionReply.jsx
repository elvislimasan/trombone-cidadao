import React, { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, FileText } from 'lucide-react';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function budgetAmount(value) {
  if (value >= 1_000_000 && value % 1000 === 0) {
    return `R$ ${number.format(value / 1_000_000)} ${value === 1_000_000 ? 'milhão' : 'milhões'}`;
  }
  return value >= 1000 && value % 1000 === 0 ? `R$ ${number.format(value / 1000)} mil` : currency.format(value);
}

const billReference = item => item.number ? `Projeto nº ${item.number}` : item.label;

function SessionVotes({ items }) {
  return <ul className="tom-session-votes" aria-label="Resultados das matérias">
    {items.map(item => <li key={item.id}>
      {item.title && <h4>{item.title}</h4>}
      <p>{item.description}</p>
      <div className="tom-session-vote-meta">
        <span className="tom-vote-outcome">{item.outcome}</span>
        {item.href ? <Link to={item.href}>{item.label} <ArrowUpRight size={14} aria-hidden="true" /></Link> : <span>{item.label}</span>}
        {item.documentHref && <a href={item.documentHref} target="_blank" rel="noreferrer" aria-label={`PDF de ${item.label}`}>PDF</a>}
      </div>
    </li>)}
  </ul>;
}

function SessionBudget({ items }) {
  return <section className="tom-session-insight" aria-label="Valores dos projetos">
    {items.map(item => <div key={item.id}>
      <h4>{billReference(item)} · {item.outcome}</h4>
      <dl>
        <div className="tom-budget-total"><dt>{item.budget.label}</dt><dd>{budgetAmount(item.budget.amount)}</dd></div>
        {item.budget.allocations?.map(row => <div key={row.label} className="tom-budget-allocation">
          <dt>{row.label}</dt><dd>{budgetAmount(row.amount)}</dd>
        </div>)}
      </dl>
    </div>)}
  </section>;
}

export default function TomSessionReply({ votes, sessionAction, limitation }) {
  const sourceId = useId();
  const detailId = useId();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [activeDetail, setActiveDetail] = useState(null);
  const featured = votes.items.find(item => item.id === votes.featuredId);
  const budgeted = votes.items.filter(item => item.budget);
  const transport = featured?.budget?.transport;
  const projectLabel = `${votes.approvedProjects} ${votes.approvedProjects === 1 ? 'projeto de lei' : 'projetos de lei'}`;

  function setSources(open) {
    setSourceOpen(open);
    if (open) setActiveDetail(null);
  }

  function toggleDetail(detail) {
    setSourceOpen(false);
    setActiveDetail(current => current === detail ? null : detail);
  }

  return <>
    <div className="tom-answer tom-answer-session">
      {votes.approvedProjects && votes.date ? <p className="tom-summary">
        Na sessão de <strong>{votes.date}</strong>, a Câmara aprovou{' '}
        <button type="button" className="tom-session-count" aria-expanded={sourceOpen} aria-controls={sourceId} onClick={() => setSources(!sourceOpen)}>{projectLabel}</button>.
      </p> : <p className="tom-summary">{votes.intro}</p>}
      {featured && <p className="tom-session-highlight">
        {votes.total > 1 ? 'Um deles' : 'A proposta'} prevê {featured.budget.verb} <strong>{budgetAmount(featured.budget.amount)}</strong> {featured.budget.purpose}.
      </p>}
      {budgeted.length > 0 && <div id={detailId} hidden={!activeDetail}>
        {activeDetail === 'budget' && <SessionBudget items={budgeted} />}
        {activeDetail === 'transport' && transport && <section className="tom-session-insight" aria-label="Transporte escolar">
          <p>O {billReference(featured).toLowerCase()} prevê reduzir em <strong>{budgetAmount(transport.reduction)}</strong> a verba do transporte escolar do ensino fundamental para cobrir parte do remanejamento.</p>
          <a href={transport.documentHref} target="_blank" rel="noreferrer" className="tom-session-document">Ver trecho do projeto <ArrowUpRight size={14} aria-hidden="true" /></a>
        </section>}
      </div>}
      <details id={sourceId} className="tom-evidence tom-session-source" open={sourceOpen} onToggle={event => setSources(event.currentTarget.open)}>
        <summary>
          <FileText size={15} aria-hidden="true" />
          <span>{featured ? <>Fonte do destaque · <span className="tom-session-reference">{featured.number ? `Projeto ${featured.number}` : featured.label}</span></> : 'Fontes da sessão'}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        {sourceOpen && <>
          <SessionVotes items={votes.items} />
          {limitation && <p className="tom-limitation">{limitation}</p>}
          {sessionAction && <Link to={sessionAction.to} className="tom-session-document">Ver sessão completa <ArrowUpRight size={14} aria-hidden="true" /></Link>}
        </>}
      </details>
    </div>
    {budgeted.length > 0 && <div className="tom-shortcuts" role="group" aria-label="Detalhes da votação">
      <button type="button" aria-expanded={activeDetail === 'budget'} aria-controls={detailId} onClick={() => toggleDetail('budget')}>Ver os valores</button>
      {transport && <button type="button" aria-expanded={activeDetail === 'transport'} aria-controls={detailId} onClick={() => toggleDetail('transport')}>Transporte escolar</button>}
    </div>}
  </>;
}

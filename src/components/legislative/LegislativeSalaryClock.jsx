import React, { useEffect, useId, useState } from 'react';
import { ArrowUpRight, ChevronRight, Pause, Play } from 'lucide-react';
import { legislativeDate } from '@/lib/legislative';
import { legislativeAccruedSalary, legislativeCurrentRemuneration } from '@/lib/legislativeRemuneration';
import './legislative-salary-clock.css';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function LegislativeSalaryClock({ cityId }) {
  const heading = useId();
  const [now, setNow] = useState(Date.now), [paused, setPaused] = useState(false);
  const policy = legislativeCurrentRemuneration(cityId, now);
  useEffect(() => {
    if (paused || !policy) return;
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer);document.removeEventListener('visibilitychange', tick); };
  }, [paused, policy]);
  if (!policy) return null;
  const cents = legislativeAccruedSalary(policy, now);
  const parts = money.formatToParts(cents / 100);
  const whole = parts.filter(part => ['integer', 'group'].includes(part.type)).map(part => part.value).join('');
  const fraction = parts.find(part => part.type === 'fraction')?.value;
  const note = `${heading}-note`;

  function togglePaused() {
    if (paused) setNow(Date.now());
    setPaused(!paused);
  }

  return <section className="legislative-salary-clock" aria-labelledby={heading}>
    <header className="legislative-salary-clock-heading">
      <div>
        <h2 id={heading}>Salários dos vereadores desde a posse</h2>
        <p>Mandato {policy.term}</p>
      </div>
      <button type="button" aria-label={paused ? 'Retomar contador de salários' : 'Pausar contador de salários'} title={paused ? 'Retomar' : 'Pausar'} onClick={togglePaused}>
        {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      </button>
    </header>
    <div className="legislative-salary-clock-value" role="timer" aria-live="off" aria-label={`Estimativa acumulada de salários, ${parts.map(part => part.value).join('')}`} aria-describedby={note} data-cents={cents}>
      <span className="legislative-salary-clock-currency" aria-hidden="true">R$</span>
      <span aria-hidden="true">{whole}<span className="legislative-salary-clock-cents">,{fraction}</span></span>
    </div>
    <p className="legislative-salary-clock-basis">{policy.seats} vereadores × {money.format(policy.monthlyCents / 100)} por mês, contados a cada segundo desde <time dateTime={policy.start}>{legislativeDate(policy.start)}</time>.</p>
    <footer className="legislative-salary-clock-footer">
      <p id={note} className="legislative-salary-clock-note">Estimativa · pagamentos não confirmados{paused && ' · pausado'}</p>
      <details>
        <summary>Como calculamos<ChevronRight size={15} aria-hidden="true" /></summary>
        <div>
          <p>Multiplicamos o salário mensal de referência pelos {policy.seats} cargos da Câmara e pelo tempo desde {legislativeDate(policy.start)}. Somamos os meses completos e a fração do mês atual, pelos segundos decorridos no horário de Fortaleza. O contador acompanha o mandato inteiro, independentemente dos filtros de propostas.</p>
          <p>Estimativa de salários brutos (base de 2025), sem confirmação dos pagamentos. Não inclui 13º, adicional de férias, encargos, verbas extras, descontos, revisões anuais ou ajustes por vagas e afastamentos. O movimento do contador não representa transferências de dinheiro em tempo real.</p>
          <a href={policy.salarySource} target="_blank" rel="noreferrer">Resolução 8/2023 · salário-base<ArrowUpRight size={14} aria-hidden="true" /></a>
          <a href={policy.termSource} target="_blank" rel="noreferrer">Ata de posse · composição e mandato<ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </details>
    </footer>
  </section>;
}

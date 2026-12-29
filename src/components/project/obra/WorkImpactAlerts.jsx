import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Construction } from 'lucide-react';
import CityEventForm from '@/components/agora/CityEventForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useCanManageCityEvents, useCityEventActions } from '@/hooks/useCityEvents';
import { statusDe } from '@/lib/cityEvents';
import { supabase } from '@/lib/customSupabaseClient';
import { guideLocation } from '@/lib/guideLocation';

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export default function WorkImpactAlerts({ work }) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const inFlight = useRef(false);
  const { podeGerir, papel, bairrosDesignados, restritoABairros } = useCanManageCityEvents(work.city_id);
  const actions = useCityEventActions();

  useEffect(() => {
    let active = true;
    supabase.rpc('work_impact_alerts', { p_work: work.id }).then(({ data, error }) => {
      if (active) setResult({ data, error });
    });
    return () => { active = false; };
  }, [work.id, revision]);

  const publish = async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      if (await actions.criar(values, work.id)) {
        setOpen(false);
        setRevision(value => value + 1);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return <section className="border-t border-edge-subtle px-5 py-5 sm:px-6" aria-labelledby="work-impact-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="work-impact-title" className="flex items-center gap-2 text-lg font-bold text-content-primary">
        <Construction size={20} className="text-brand" aria-hidden="true" /> Avisos de impacto
      </h2>
      {work.city_id && podeGerir && <Button variant="outline" className="min-h-11" onClick={() => setOpen(true)}>Publicar aviso</Button>}
    </div>
    {!result && <p role="status" className="mt-2 text-sm text-content-secondary">Carregando avisos…</p>}
    {result?.error && <p role="status" className="mt-2 text-sm text-content-secondary">
      Não foi possível carregar os avisos. <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button>
    </p>}
    {result?.data?.length === 0 && <p className="mt-2 text-sm text-content-secondary">Nenhum aviso publicado para esta obra.</p>}
    {result?.data?.length > 0 && <ul className="mt-2 divide-y divide-edge-subtle">
      {result.data.map(event => <li key={event.id}>
        <Link to={`/agora/${event.id}`} className="block min-h-11 py-2 text-sm hover:underline">
          <span className="block break-words font-semibold">{event.title}</span>
          <span className="text-xs text-content-secondary">{statusDe(event.status).rotulo} · {date.format(new Date(event.started_at))}</span>
        </Link>
      </li>)}
    </ul>}
    {open && <Dialog open onOpenChange={value => { if (!inFlight.current) setOpen(value); }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] max-w-2xl overflow-y-auto overscroll-contain">
        <DialogTitle className="sr-only">Publicar aviso de impacto</DialogTitle>
        <CityEventForm cityId={work.city_id} papel={papel} bairrosDesignados={bairrosDesignados}
          restritoABairros={restritoABairros} workImpact={{ title: work.title, position: guideLocation(work.location) }}
          salvando={actions.salvando} aoSalvar={publish} aoCancelar={() => { if (!inFlight.current) setOpen(false); }} />
      </DialogContent>
    </Dialog>}
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, MapContainer, Popup, useMap } from 'react-leaflet';
import { CheckCircle2, Lightbulb, Loader2, Repeat2, TreeDeciduous, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import MapDisplayControls, { CurrentLocationMarker, MapBaseLayer, MAP_LAYER } from './MapDisplayControls';
import { supabase } from '@/lib/customSupabaseClient';

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const matchLabels = new Map([['pole', 'Mesmo poste e defeito'], ['tree', 'Mesma árvore e serviço']]);
const criteria = [
  { icon: Lightbulb, label: 'O mesmo defeito no mesmo poste' },
  { icon: TreeDeciduous, label: 'O mesmo serviço na mesma árvore' },
];

function FitResults({ reports }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(reports.map(report => [report.latitude, report.longitude]), { maxZoom: 16, padding: [24, 24] });
  }, [map, reports]);
  return null;
}

export default function ReportRecurrenceDialog({ cityId, cityName, category, onClose }) {
  const map = useRef(null);
  const [layer, setLayer] = useState(MAP_LAYER.STANDARD);
  const [position, setPosition] = useState(null);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    supabase.rpc('report_recurrence_map', { p_city: cityId || null, p_category: category === 'all' ? null : category })
      .then(({ data, error }) => {
        if (active) setResult({ data: data?.filter(report => matchLabels.has(report.match_kind)), error });
      });
    return () => { active = false; };
  }, [cityId, category, revision]);

  const reports = result?.data;
  const scope = [cityName || 'Todas as cidades', 'Últimos 12 meses', 'Até 100 relatos'];
  return (
    <Dialog open onOpenChange={value => { if (!value) onClose(); }}>
      <DialogContent hideClose className="max-h-[90dvh] w-[calc(100%_-_1rem)] max-w-5xl gap-4 overflow-y-auto overscroll-contain rounded-2xl border-edge-subtle bg-surface-raised p-4 sm:p-6">
        <header className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtleBg text-brand-subtleFg">
            <Repeat2 size={20} />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <DialogTitle className="text-lg font-bold leading-tight text-content-primary">Mapa de reincidências</DialogTitle>
            <ul aria-label="Recorte da consulta" className="flex flex-wrap gap-1.5">
              {scope.map(item => <li key={item} className="rounded-full border border-edge-subtle bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-content-secondary">{item}</li>)}
            </ul>
          </div>
          <DialogClose className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-content-secondary transition-colors hover:bg-surface-subtle hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            <X size={20} aria-hidden="true" />
            <span className="sr-only">Fechar</span>
          </DialogClose>
        </header>

        <section className="rounded-xl bg-surface-sunken p-3">
          <DialogDescription className="text-xs font-semibold text-content-secondary">
            Conta como reincidência um novo relato, depois de uma resolução, com:
          </DialogDescription>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {criteria.map(({ icon: Icon, label }) => <li key={label} className="flex items-center gap-2 text-sm text-content-primary">
              <Icon size={16} aria-hidden="true" className="shrink-0 text-content-secondary" /> {label}
            </li>)}
          </ul>
        </section>

        {!result && <div role="status" className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-edge-default px-4 py-10 text-sm text-content-secondary">
          <Loader2 size={18} aria-hidden="true" className="animate-spin" /> Buscando reincidências…
        </div>}
        {result?.error && <div role="status" className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-edge-default px-4 py-8 text-center">
          <p className="text-sm text-content-secondary">Não foi possível consultar as reincidências.</p>
          <Button variant="outline" onClick={() => setRevision(value => value + 1)}>Tentar novamente</Button>
        </div>}
        {reports?.length === 0 && <div role="status" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-edge-default px-4 py-8 text-center">
          <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-success-bg text-success-fg">
            <CheckCircle2 size={20} />
          </span>
          <p className="text-sm font-semibold text-content-primary">Nenhuma reincidência neste recorte</p>
          <p className="max-w-sm text-xs text-content-secondary">Nenhum poste ou árvore voltou a ter o mesmo problema depois de resolvido no período.</p>
        </div>}
        {reports?.length > 0 && <p role="status" className="-mb-1 text-sm font-semibold text-content-primary">
          {reports.length === 1 ? '1 reincidência encontrada' : `${reports.length} reincidências encontradas`}
        </p>}
        {reports?.length > 0 && <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="relative isolate h-56 min-w-0 overflow-hidden rounded-xl border border-edge-subtle sm:h-72 md:h-[27rem]">
            <MapContainer ref={map}
              className="h-full w-full [&_.leaflet-control-zoom]:!bottom-auto [&_.leaflet-control-zoom]:!top-0 [&_.leaflet-control-zoom_a]:!h-11 [&_.leaflet-control-zoom_a]:!w-11 [&_.leaflet-control-zoom_a]:!leading-[2.75rem]"
              center={[reports[0].latitude, reports[0].longitude]} zoom={15} scrollWheelZoom={false}>
              <MapBaseLayer layer={layer} />
              <FitResults reports={reports} />
              <CurrentLocationMarker position={position} />
              {reports.map(report => <CircleMarker key={report.id} center={[report.latitude, report.longitude]} radius={8}
                pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#d72517', fillOpacity: 0.9 }}>
                <Popup><Link to={`/bronca/${report.id}`}>{report.title}</Link></Popup>
              </CircleMarker>)}
            </MapContainer>
            <MapDisplayControls mapRef={map} layer={layer} onLayerChange={setLayer} onLocated={setPosition} className="absolute right-2 top-2 z-[500]" />
          </div>
          <ul aria-label="Registros de reincidência" className="divide-y divide-edge-subtle md:max-h-[27rem] md:overflow-y-auto">
            {reports.map(report => <li key={report.id} className="space-y-2 px-1 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="rounded-full bg-brand-subtleBg px-2 py-0.5 font-semibold text-brand-subtleFg">{matchLabels.get(report.match_kind)}</span>
                <span className="text-content-secondary">{date.format(new Date(report.recorded_at))}</span>
              </div>
              <div className="space-y-0.5">
                <Link className="block break-words font-bold text-content-primary hover:underline" to={`/bronca/${report.id}`}>{report.title}</Link>
                {report.address && <p className="break-words text-xs text-content-secondary">{report.address}</p>}
              </div>
              <div className="border-l-2 border-edge-default pl-3">
                <span className="block text-xs text-content-secondary">
                  Relato anterior · resolvido em {date.format(new Date(report.previous_resolved_at))}
                </span>
                <Link className="flex min-h-11 items-center break-words text-sm font-semibold text-brand hover:underline" to={`/bronca/${report.previous_id}`}>
                  {report.previous_title || 'Ver relato anterior'}
                </Link>
              </div>
            </li>)}
          </ul>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

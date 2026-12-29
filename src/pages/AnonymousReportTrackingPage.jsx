import { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, CalendarDays, CheckCircle2, ClipboardCheck, Clock, Copy, FileText, ImagePlus, Loader2, Lock, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUpload } from '@/contexts/UploadContext';
import { supabase } from '@/lib/customSupabaseClient';
import { getBaseAppUrl } from '@/lib/shareUtils';

const panel = 'min-w-0 rounded-2xl border border-edge-subtle bg-surface-raised p-4 sm:p-6 lg:p-8';
const primaryAction = 'min-h-11 gap-2 rounded-xl bg-brand px-4 font-semibold text-content-onBrand hover:bg-brand-hover';
const secondaryAction = 'min-h-11 gap-2 rounded-xl border-edge-default px-4 font-semibold hover:bg-surface-subtleHover';
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

const approved = {
  label: 'Publicação aprovada', icon: CheckCircle2, tone: 'bg-success-bg text-success-fg',
};

const reportStatuses = {
  pending: { label: 'Aguardando atendimento', icon: Clock, tone: 'bg-status-pendingBg text-status-pendingFg' },
  'in-progress': { label: 'Em andamento', icon: Clock, tone: 'bg-status-progressBg text-status-progressFg' },
  pending_resolution: { label: 'Aguardando confirmação da resolução', icon: Clock, tone: 'bg-status-progressBg text-status-progressFg' },
  resolved: { label: 'Resolvida', icon: CheckCircle2, tone: 'bg-status-resolvedBg text-status-resolvedFg' },
  duplicate: { label: 'Identificada como duplicada', icon: Copy, tone: 'bg-status-duplicateBg text-status-duplicateFg' },
};

function trackingStatus(report) {
  if (report.moderationStatus === 'rejected') return {
    label: 'Publicação recusada', icon: AlertCircle, tone: 'bg-danger-subtleBg text-danger-subtleFg',
    detail: 'O relato não foi publicado.',
  };
  if (report.moderationStatus !== 'approved') return {
    label: 'Aguardando moderação', icon: Clock, tone: 'bg-status-pendingBg text-status-pendingFg',
    detail: 'O relato ainda não está visível para a comunidade.',
  };
  return reportStatuses[report.status] || approved;
}

function TrackingSummary({ report, reportId, onManageMedia }) {
  const { label, icon: StatusIcon, tone, detail } = trackingStatus(report);
  const date = report.createdAt ? new Date(report.createdAt) : null;
  const hasDate = date && Number.isFinite(date.getTime());

  return (
    <article className={panel} aria-labelledby="tracking-report-name">
      <h2 id="tracking-report-name" className="break-words text-xl font-bold leading-tight sm:text-2xl">
        {report.title || 'Bronca sem título'}
      </h2>
      <div className={`mt-4 flex items-start gap-3 rounded-xl px-3 py-3 sm:mt-5 sm:gap-4 sm:p-4 ${tone}`}>
        <StatusIcon className="mt-1 h-5 w-5 shrink-0 sm:h-6 sm:w-6" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-semibold">Situação atual</p>
          <p className="mt-0.5 break-words text-lg font-extrabold leading-snug sm:text-xl">{label}</p>
          {detail && <p className="mt-1 text-sm leading-snug">{detail}</p>}
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-edge-subtle pt-4 sm:gap-5 sm:pt-5">
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-sm text-content-secondary">
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" /> Protocolo
          </dt>
          <dd className="mt-1.5 break-words font-mono text-sm font-semibold sm:text-base" translate="no">
            {report.protocol || 'Não informado'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-sm text-content-secondary">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" /> Registrada em
          </dt>
          <dd className="mt-1.5 text-sm font-semibold tabular-nums sm:text-base">
            {hasDate ? <time dateTime={report.createdAt}>{dateFormat.format(date)}</time> : 'Não informada'}
          </dd>
        </div>
      </dl>
      {(report.published || onManageMedia) && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-edge-subtle pt-4">
          {report.published && (
            <Button asChild variant="outline" className={secondaryAction}>
              <Link to={`/bronca/${reportId}`}>
                Ver bronca pública <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </Button>
          )}
          {onManageMedia && (
            <Button type="button" variant="outline" className={secondaryAction} onClick={onManageMedia}>
              <ImagePlus size={17} aria-hidden="true" /> Adicionar ou reenviar anexos
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

function PrivateTrackingLink({ link }) {
  const [copyStatus, setCopyStatus] = useState('');

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('manual');
    }
  };

  return (
    <section className={panel} aria-labelledby="tracking-link-title">
      <h2 id="tracking-link-title" className="flex items-center gap-2 text-base font-bold sm:text-lg">
        <Lock className="h-5 w-5 shrink-0 text-brand-subtleFg" aria-hidden="true" /> Link privado
      </h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-content-secondary">
        Guarde o link para consultar a bronca. Quem tiver acesso a ele pode acompanhar a situação por até 1 ano a partir do registro.
      </p>
      <Button type="button" className={`mt-4 w-full sm:w-auto ${primaryAction}`} onClick={copyLink}>
        <Copy size={17} aria-hidden="true" /> Copiar link privado
      </Button>
      <div role="status">
        {copyStatus === 'copied' && <p className="mt-2 text-sm font-semibold text-success-fg">Link copiado.</p>}
        {copyStatus === 'manual' && <p className="mt-2 text-sm text-content-secondary">Selecione e copie o link abaixo.</p>}
      </div>
      {copyStatus === 'manual' && (
        <input
          aria-label="Link privado de acompanhamento"
          className="mt-2 min-h-11 w-full rounded-lg border border-edge-default bg-surface-subtle px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          readOnly
          spellCheck={false}
          value={link}
          onFocus={event => event.currentTarget.select()}
        />
      )}
    </section>
  );
}

export default function AnonymousReportTrackingPage() {
  const { reportId } = useParams();
  const { pathname, hash, state } = useLocation();
  const heading = useRef(null);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const { activeUploads, reports, showMediaManager } = useUpload();
  const token = hash.slice(1);
  const hasToken = /^\d{13}\.[0-9a-f]{64}$/.test(token);
  const key = `${reportId}:${token}:${revision}`;
  const current = result?.key === key ? result : null;
  const unavailable = !hasToken || current?.unavailable;

  useEffect(() => {
    if (state?.fromSubmission) heading.current?.focus({ preventScroll: true });
  }, [state?.fromSubmission]);

  useEffect(() => {
    if (!hasToken) return undefined;
    let active = true;
    supabase.functions.invoke('track-anonymous-report', { body: { reportId, token } })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) setResult({ key, unavailable: error?.context?.status === 404, error: true });
        else setResult({ key, report: data });
      })
      .catch(() => { if (active) setResult({ key, error: true }); });
    return () => { active = false; };
  }, [hasToken, key, reportId, token]);

  const savedReport = reports.find(item => item.reportId === reportId);
  const needsMediaRecovery = state?.mediaPending || Object.values(activeUploads).some(
    item => item.reportId === reportId && item.status === 'error',
  );
  const trackingLink = unavailable ? null : new URL(`${pathname}${hash}`, getBaseAppUrl()).href;

  return (
    <section className="page-shell-fluid py-5 sm:py-8 lg:py-10" aria-labelledby="tracking-title">
      <Helmet>
        <title>Acompanhar bronca | Trombone Cidadão</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      <header className="mb-5 flex items-center gap-3 sm:mb-7 sm:gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-subtleBg text-brand-subtleFg sm:h-12 sm:w-12">
          <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 ref={heading} tabIndex={-1} id="tracking-title" className="text-2xl font-extrabold leading-tight tracking-tight text-content-primary focus:outline-none sm:text-3xl lg:text-4xl">
          Acompanhar bronca
        </h1>
      </header>

      <div className="grid items-start gap-3 sm:gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {current?.report ? (
          <TrackingSummary
            report={current.report}
            reportId={reportId}
            onManageMedia={savedReport && needsMediaRecovery ? () => showMediaManager(savedReport) : undefined}
          />
        ) : (
          <div className={panel}>
            <div className="flex items-start gap-2.5" role="status">
              {unavailable || current?.error ? (
                <AlertCircle size={20} className="mt-0.5 shrink-0 text-danger-subtleFg" aria-hidden="true" />
              ) : (
                <Loader2 size={20} className="mt-0.5 shrink-0 text-brand-subtleFg motion-safe:animate-spin" aria-hidden="true" />
              )}
              <div>
                <h2 className="font-bold">
                  {unavailable ? 'Link privado inválido ou expirado' : current?.error ? 'Não foi possível consultar a bronca' : 'Consultando bronca…'}
                </h2>
                {unavailable && <p className="mt-1 text-sm text-content-secondary">Abra o link completo do comprovante.</p>}
              </div>
            </div>
            {current?.error && !unavailable && (
              <Button type="button" variant="outline" className={`mt-4 ${secondaryAction}`} onClick={() => setRevision(value => value + 1)}>
                <RefreshCw size={16} aria-hidden="true" /> Tentar novamente
              </Button>
            )}
          </div>
        )}
        {trackingLink && <PrivateTrackingLink key={trackingLink} link={trackingLink} />}
      </div>
    </section>
  );
}

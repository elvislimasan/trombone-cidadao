import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, X } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import TomMascot from '@/components/mascot/TomMascot';
import ReportUploadIndicator from '@/components/ReportUploadIndicator';
import { useUpload } from '@/contexts/UploadContext';

export default function ReportSubmissionNotice({ showConfirmation = true }) {
  const [submission, setSubmission] = useState(null);
  useEffect(() => {
    if (!showConfirmation) {
      setSubmission(null);
      return undefined;
    }
    const received = ({ detail }) => {
      setSubmission(detail.municipal || (detail.anonymous && detail.trackingToken) ? null : detail);
    };
    window.addEventListener('report-submitted', received);
    return () => window.removeEventListener('report-submitted', received);
  }, [showConfirmation]);
  const confirmation = showConfirmation ? submission : null;
  return <>
    {confirmation && <SubmissionCard submission={confirmation} onClose={() => setSubmission(null)} />}
    <ReportUploadIndicator excludedReportId={confirmation?.id} />
  </>;
}

function SubmissionCard({ submission, onClose }) {
  const { activeUploads = {}, reports = [], showMediaManager } = useUpload();
  const submissionUploads = Object.values(activeUploads).filter(item => item.reportId === submission.id);
  const inProgress = submissionUploads.filter(item => item.status !== 'completed' && item.status !== 'error');
  const needsMediaRecovery = submission.mediaPending || submissionUploads.some(item => item.status === 'error');
  const progress = submissionUploads.length
    ? Math.round(submissionUploads.reduce((sum, item) => sum + item.progress, 0) / submissionUploads.length)
    : 0;
  const isFinalizing = inProgress.length > 0 && inProgress.every(item => item.status === 'finalizing' || item.progress >= 100);
  const mediaStatus = inProgress.length ? (isFinalizing ? 'Finalizando anexos…' : 'Enviando anexos…')
    : needsMediaRecovery ? 'Anexos pendentes' : 'Anexos enviados';
  const title = submission.published ? 'Bronca publicada' : 'Bronca recebida';
  const description = submission.published
    ? 'Seu relato já está visível para a comunidade.'
    : 'Recebemos seu relato. Agora ele aguarda análise.';
  return <aside aria-label="Confirmação de envio" className="report-submission-notice" data-published={!!submission.published}>
    <div className="report-notice-heading">
      <TomMascot mood={submission.published ? 'celebrate' : 'neutral'} size={64} className="report-notice-tom" />
      <div role="status" className="report-notice-message"><h2>{title}</h2><p>{description}</p></div>
      <button type="button" aria-label="Fechar confirmação de envio" onClick={onClose} className="report-notice-close"><X size={18} aria-hidden="true" /></button>
    </div>
    {(submissionUploads.length > 0 || needsMediaRecovery) && <div className="report-notice-upload">
      <div className="report-notice-upload-status">
        <span role="status">{mediaStatus}</span>
        {inProgress.length > 0 && !isFinalizing && <span aria-hidden="true">{progress}%</span>}
      </div>
      {inProgress.length > 0 && <Progress aria-label="Progresso do envio de anexos" value={progress}
        className="h-1.5" indicatorClassName="motion-reduce:transition-none" />}
      {needsMediaRecovery && <button type="button" className="report-notice-link"
        onClick={() => showMediaManager(reports.find(item => item.reportId === submission.id))}>Adicionar ou reenviar fotos</button>}
    </div>}
    <div className="report-notice-footer">
      <div className="report-notice-details">
        {submission.title && <p className="report-notice-report" title={submission.title}>{submission.title}</p>}
        {submission.protocol && <p className="report-notice-protocol">Protocolo <strong>{submission.protocol}</strong></p>}
      </div>
      {!submission.anonymous && <Link to={submission.published ? `/bronca/${submission.id}` : '/perfil'} onClick={onClose} className="report-notice-link">{submission.published ? 'Ver bronca' : 'Minhas broncas'}<ArrowUpRight size={17} aria-hidden="true" /></Link>}
    </div>
    {submission.anonymous && <p className="report-notice-anonymous">Guarde o protocolo. O envio sem conta não aparece nas suas broncas do Perfil.</p>}
  </aside>;
}

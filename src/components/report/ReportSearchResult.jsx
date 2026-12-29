import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import StatusBadge from '@/design-system/primitives/StatusBadge';

export default function ReportSearchResult({ report }) {
  const [failedPhotos, setFailedPhotos] = useState([]);
  const photo = [report.featured_image_url, ...(report.report_media || []).map(media => media.url)]
    .find(url => url && !failedPhotos.includes(url));
  const titleId = `report-search-title-${report.id}`;
  const city = [report.city?.name, report.city?.states?.uf].filter(Boolean).join(' · ');
  const addressIncludesCity = report.city?.name && report.address
    ?.toLocaleLowerCase('pt-BR').includes(report.city.name.toLocaleLowerCase('pt-BR'));
  const location = [report.address, !addressIncludesCity && city].filter(Boolean).join(' · ');

  return (
    <li>
      <Link
        to={`/bronca/${report.id}`}
        aria-labelledby={titleId}
        className="group flex min-h-12 min-w-0 items-start gap-3 rounded-2xl border border-edge-subtle bg-surface-raised p-3.5 transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:gap-4 sm:p-4"
      >
        {photo && (
          <img
            key={photo}
            src={photo}
            alt=""
            width={96}
            height={96}
            loading="lazy"
            decoding="async"
            onError={() => setFailedPhotos(urls => [...urls, photo])}
            className="h-20 w-20 shrink-0 rounded-xl bg-surface-subtle object-cover sm:h-24 sm:w-24"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="break-words text-base font-bold leading-snug text-content-primary group-hover:text-brand">
            {report.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {report.status === 'pending_resolution' ? (
              <span className="rounded-full border border-status-progressBorder bg-status-progressBg px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide text-status-progressFg">Verificando resolução</span>
            ) : report.status && <StatusBadge status={report.status} />}
            {report.category?.name && <span className="min-w-0 break-words text-xs font-medium text-content-secondary">{report.category.name}</span>}
          </div>
          {report.description && <p className="mt-2 line-clamp-2 break-words text-sm text-content-secondary">{report.description}</p>}
          {location && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-content-secondary">
              <MapPin className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{location}</span>
            </p>
          )}
          {report.protocol && <p className="mt-1.5 break-words text-xs text-content-secondary">Protocolo {report.protocol}</p>}
        </div>
      </Link>
    </li>
  );
}

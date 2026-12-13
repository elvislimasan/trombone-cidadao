import React, { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Landmark, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import useLegislativeData from '@/hooks/useLegislativeData';
import { legislativeDate, legislativePath, legislativePreview } from '@/lib/legislative';

const pageParam = 'paginaSolicitacoes';
const titleId = 'solicitacoes-dos-vereadores';
const linkStyle = 'rounded-sm hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand';

function RequestCard({ request, cityId }) {
  const reference = [request.number, request.year].filter(Boolean).join('/');

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-edge-subtle bg-surface-base p-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {request.authors.map((author) => (
          <li key={author.id} className="flex min-w-0 max-w-full items-center gap-2.5">
            <Avatar aria-hidden="true">
              {author.photo_url && <AvatarImage src={author.photo_url} alt="" width={40} height={40} loading="lazy" className="object-cover object-top" />}
              <AvatarFallback className="bg-surface-subtle text-content-tertiary"><User size={18} /></AvatarFallback>
            </Avatar>
            <span className="min-w-0 break-words text-sm font-bold text-content-primary">{author.name || 'Nome não informado'}</span>
          </li>
        ))}
      </ul>
      <div>
        <h3 className="break-words text-base font-bold text-content-primary">
          <Link to={legislativePath(cityId, `/materias/${request.id}`)} className={linkStyle}>
            {request.type_name || 'Solicitação'}{reference && ` ${reference}`}
            <ChevronRight size={16} aria-hidden="true" className="ml-1 inline-block align-text-bottom text-brand" />
          </Link>
        </h3>
        <p className="mt-1 line-clamp-4 break-words text-sm leading-relaxed text-content-secondary">
          {legislativePreview(request.summary, request.group_key) || 'Ementa não informada pela fonte.'}
        </p>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t border-edge-subtle pt-1 text-xs text-content-secondary">
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          <span>{request.association === 'reviewed' ? 'Vínculo revisado' : 'Vínculo por nome da rua'}</span>
          {request.presented_on && <time dateTime={request.presented_on}>{legislativeDate(request.presented_on)}</time>}
        </div>
        <a
          href={request.source_url}
          target="_blank"
          rel="noreferrer"
          aria-label={reference ? `Fonte oficial da solicitação ${reference}` : undefined}
          className={`${linkStyle} inline-flex min-h-11 items-center gap-1 font-semibold text-brand`}
        >
          Fonte oficial<ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

export default function StreetLegislativeRequests({ streetId, cityId }) {
  const [params] = useSearchParams();
  const rawPage = Number(params.get(pageParam));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 2147483647 ? rawPage : 1;
  const [revision, setRevision] = useState(0);
  const heading = useRef(null);
  const { data, error, loading } = useLegislativeData(cityId, 'street_requests', { street_id: streetId, page }, revision);

  const showLoading = params.has(pageParam) || revision > 0;
  if (error?.notInstalled || (!error && (loading ? !showLoading : !data?.total))) return null;

  const pageLink = (next) => {
    const search = new URLSearchParams(params);
    search.set(pageParam, next);
    return { search: search.toString() };
  };
  const focusHeading = (event) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) heading.current?.focus();
  };
  const pages = data ? Math.ceil(data.total / data.page_size) : 0;

  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-3xl border border-edge-subtle bg-surface-raised shadow-elevation-1">
      <div className="flex items-center gap-3 p-4 sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtleBg text-brand-subtleFg">
          <Landmark size={20} aria-hidden="true" />
        </span>
        <h2 id={titleId} ref={heading} tabIndex={-1} className="scroll-mt-24 text-lg font-bold text-content-primary">Solicitações dos vereadores</h2>
      </div>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        {loading && <p role="status" className="text-sm text-content-secondary">Consultando solicitações…</p>}
        {error && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-content-secondary">Não foi possível consultar as solicitações.</p>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setRevision((value) => value + 1)}>Tentar novamente</Button>
          </div>
        )}
        {data?.requests?.length > 0 && (
          <div className="grid gap-3 xl:grid-cols-2">
            {data.requests.map((request) => <RequestCard key={request.id} request={request} cityId={cityId} />)}
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Páginas de solicitações dos vereadores" className="mt-4 flex flex-wrap items-center gap-2 text-sm text-content-secondary">
            {data.page > 1 && <Button asChild variant="outline" className="min-h-11"><Link to={pageLink(data.page - 1)} preventScrollReset onClick={focusHeading}>Anterior</Link></Button>}
            <span className="px-2 tabular-nums">Página {data.page} de {pages}</span>
            {data.page < pages && <Button asChild variant="outline" className="min-h-11"><Link to={pageLink(data.page + 1)} preventScrollReset onClick={focusHeading}>Próxima</Link></Button>}
          </nav>
        )}
      </div>
    </section>
  );
}

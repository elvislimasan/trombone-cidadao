import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Instagram } from 'lucide-react';
import TimeAgo from '@/components/TimeAgo';
import FeedCardMedia from '@/components/feed/FeedCardMedia';
import { computeSignals } from '@/components/feed/FeedCardSignals';
import FeedCommentsSheet from '@/components/feed/FeedCommentsSheet';
import StatusBadge from '@/design-system/primitives/StatusBadge';
import Icon, { categoryIconName } from '@/design-system/icons';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getReportShareUrl } from '@/lib/shareUtils';
import {
  canShareToStory,
  shareVideoToInstagramStory,
} from '@/lib/instagramStory';
import { showAppError } from '@/lib/appError';
import { useIsDesktopViewport } from '@/hooks/useIsDesktopViewport';

// Distancia em linguagem de rua: abaixo de 1 km em metros arredondados a 50,
// porque "a 347 m" sugere uma precisao que o GPS do celular nao tem.
const formatDistance = (meters) => {
  if (!Number.isFinite(meters)) return null;
  if (meters < 1000) return `a ${Math.max(50, Math.round(meters / 50) * 50)} m`;
  const km = meters / 1000;
  return `a ${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`;
};

const AuthorAvatar = ({ name, avatarUrl, sizeClassName = 'w-5 h-5', textClassName = 'text-2xs' }) => {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClassName} rounded-full object-cover flex-shrink-0 bg-surface-sunken`}
        loading="lazy"
      />
    );
  }
  const initial = (name || 'C')[0].toUpperCase();
  return (
    <div className={`${sizeClassName} rounded-full bg-surface-sunken text-content-secondary flex items-center justify-center ${textClassName} font-bold flex-shrink-0 select-none`}>
      {initial}
    </div>
  );
};

const FeedCard = ({ report, onToggleUpvote, onRequestUpdate, onRequestStory, onOpenReport, isNew = false, index = 0 }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isDesktop = useIsDesktopViewport();
  const cardRef = useRef(null);
  const [isInView, setIsInView] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentFocusRequest, setCommentFocusRequest] = useState(0);
  // A contagem vem do feed, mas a folha traz o numero atualizado ao abrir —
  // moderacao pode ter aprovado comentarios desde que o feed carregou.
  const [commentsCount, setCommentsCount] = useState(report.comments_count);
  // Status local: o modal de atualizacao pode mudar o status da bronca, e o
  // card precisa refletir isso sem esperar um refresh do feed inteiro.
  const [localStatus, setLocalStatus] = useState(report.status);
  // Favorito local, pelo mesmo motivo do status: o feed pai nao e reconsultado
  // ao salvar, entao sem espelho o icone ficava no estado antigo e a unica
  // prova do toque era um toast.
  const [localFav, setLocalFav] = useState(report.is_favorited);
  // O download do video para o cache local pode levar alguns segundos em rede
  // movel; sem indicador o usuario acha que o toque nao registrou.
  const [sharingStory, setSharingStory] = useState(false);

  useEffect(() => {
    setLocalStatus(report.status);
  }, [report.status]);

  useEffect(() => {
    setLocalFav(report.is_favorited);
  }, [report.is_favorited]);

  useEffect(() => {
    setCommentsCount(report.comments_count);
  }, [report.comments_count]);

  useEffect(() => {
    if (isDesktop) setCommentsOpen(false);
  }, [isDesktop]);

  // Reintroduzido na Task 13: a Task 12 removeu este observer do FeedCard ao
  // extrair o efeito de thumbnail para FeedCardMedia. O card observa a propria
  // entrada em tela e repassa isInView para FeedCardMedia habilitar o hook
  // useVideoThumbnail. rootMargin de 200px para a midia comecar a carregar
  // antes do card entrar em tela.
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsInView(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '200px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const createdAt = useMemo(() => new Date(report.created_at), [report.created_at]);

  const { ageDays, ageHours } = useMemo(() => {
    const ms = Date.now() - createdAt.getTime();
    return {
      ageDays: Math.max(0, Math.floor(ms / 86400000)),
      ageHours: Math.max(0, Math.floor(ms / 3600000)),
    };
  }, [createdAt]);

  const signals = useMemo(
    () => computeSignals(report, { ageDays, ageHours }),
    [report, ageDays, ageHours]
  );

  const goToReport = useCallback(() => {
    onOpenReport?.(report.id, cardRef.current);
    navigate(`/bronca/${report.id}`);
  }, [navigate, onOpenReport, report.id]);

  // Copiar link: acao direta, sem abrir a folha do sistema. Em contexto
  // inseguro (http) o clipboard nao existe, entao caimos no share nativo.
  const handleCopyLink = useCallback(async () => {
    const url = getReportShareUrl(report.id);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        return;
      }
      if (Capacitor.isNativePlatform()) {
        await Share.share({ title: report.title, url });
      }
    } catch {
      // usuario cancelou ou clipboard indisponivel
    }
  }, [report.id, report.title]);

  // Folha de compartilhamento do sistema (WhatsApp, Telegram, etc).
  const shareLink = useCallback(async () => {
    const url = getReportShareUrl(report.id);
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({ title: report.title, text: `Veja esta bronca: ${report.title}`, url });
      } else if (navigator.share) {
        await navigator.share({ title: report.title, url });
      } else {
        await handleCopyLink();
      }
    } catch {
      // usuario cancelou ou share nao suportado
    }
  }, [report.id, report.title, handleCopyLink]);

  // Quem hospeda o modal do card e o FeedPage, pelo mesmo motivo do modal de
  // atualizacao: o card tem transform, e um position:fixed dentro dele fica
  // preso ao proprio card em vez de cobrir a tela.
  const openStoryCard = useCallback(() => {
    onRequestStory?.({ ...report, status: localStatus });
  }, [onRequestStory, report, localStatus]);

  const handleShareToStory = useCallback(async () => {
    // Sem video (ou sem suporte nativo): cai no card estatico do story,
    // que funciona com a foto de capa e leva o QR code do app.
    if (!report.coverVideo || !canShareToStory()) {
      openStoryCard();
      return;
    }

    setSharingStory(true);
    try {
      const { linkAttached } = await shareVideoToInstagramStory({
        videoUrl: report.coverVideo,
        reportId: report.id,
        shareUrl: getReportShareUrl(report.id),
      });

      if (linkAttached) {
        // Nao da para saber se o Instagram renderizou o sticker: a permissao
        // de link em story e da conta do usuario, invisivel para o app.
      }
    } catch (error) {
      const reason = String(error?.message || '');

      if (reason === 'INSTAGRAM_NOT_INSTALLED') {
        showAppError({
          title: 'Instagram não encontrado',
          description: 'Instale o Instagram para postar direto no story.',
          variant: 'destructive',
        });
        return;
      }

      // Video fora dos limites do story: o card estatico ainda resolve.
      if (reason === 'VIDEO_TOO_LONG' || reason === 'VIDEO_TOO_LARGE') {
        openStoryCard();
        return;
      }

      showAppError({
        title: 'Não foi possível compartilhar',
        description: 'Tente novamente ou compartilhe o link.',
        variant: 'destructive',
      });
      await shareLink();
    } finally {
      setSharingStory(false);
    }
  }, [report.id, report.coverVideo, shareLink, openStoryCard]);

  const handleBookmark = useCallback(async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    // O icone vira antes da rede: e ele a confirmacao do toque, no lugar do
    // toast que existia so porque nada mudava na tela. Volta atras se falhar.
    const eraFavorito = localFav;
    setLocalFav(!eraFavorito);
    try {
      if (eraFavorito) {
        const { error } = await supabase.from('favorite_reports').delete()
          .eq('user_id', user.id).eq('report_id', report.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('favorite_reports').upsert(
          { user_id: user.id, report_id: report.id },
          { onConflict: 'user_id,report_id' }
        );
        if (error) throw error;
      }
    } catch {
      setLocalFav(eraFavorito);
      showAppError({ title: 'Erro ao salvar', variant: 'destructive', duration: 2000 });
    }
  }, [user, report.id, localFav, navigate]);


  const isActive = localStatus !== 'resolved' && localStatus !== 'duplicate';

  return (
    <article
      ref={cardRef}
      id={`feed-report-${report.id}`}
      className={`community-feed-card ${report.coverImage || report.coverVideo ? 'community-feed-card-has-media' : ''} tc-animate-in bg-surface-raised rounded-3xl border overflow-hidden ${
        isNew ? 'border-brand ring-2 ring-brand/25' : 'border-edge-subtle'
      }`}
      style={{ animationDelay: `${Math.min(index, 4) * 40}ms` }}
    >
      {/* Cabecalho: titulo e status antes da midia. */}
      <div className="feed-card-heading flex flex-wrap items-start gap-3 px-4 pt-4 pb-3">
        <button
          onClick={goToReport}
          className="min-h-12 flex-1 min-w-[min(100%,10rem)] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
        >
          <h3 className="font-display text-lg font-bold leading-snug line-clamp-2 text-content-primary">
            {report.title}
          </h3>
          <span className="flex flex-wrap items-center gap-1 mt-1.5 text-xs text-content-secondary min-w-0">
            <Icon
              name={categoryIconName(report.category_id)}
              size={12}
              className="flex-shrink-0"
            />
            <span className="truncate">{report.categoryName || report.category_id}</span>
            <span aria-hidden="true">·</span>
            <TimeAgo date={report.created_at} className="text-xs text-content-secondary" />
          </span>
        </button>
        <StatusBadge status={localStatus} />
      </div>

      {/* No desktop a mídia vira miniatura lateral; no celular mantém a capa. */}
      <div className="feed-card-media-slot">
        <FeedCardMedia
          report={report}
          index={index}
          isInView={isInView}
          chips={signals.chips}
          square={isDesktop && Boolean(report.coverImage || report.coverVideo)}
          onClick={goToReport}
        />
      </div>

      <div className="feed-card-body flex flex-col p-4">
        <div className="feed-card-content flex-1 min-w-0 flex flex-col">
          {report.description && (
            <button
              onClick={goToReport}
              className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
            >
              <p className="text-sm text-content-secondary line-clamp-2 leading-relaxed">
                {report.description}
              </p>
            </button>
          )}

          {/* py-0.5 dá folga vertical ao avatar: sem isso ele encostava na
              linha de cima, que tem line-clamp e nao reserva descida. */}
          {(report.authorName || report.authorAvatar) && (
            report.authorUsername ? (
              <Link
                to={`/${report.authorUsername}`}
                onClick={(e) => e.stopPropagation()}
                className="feed-card-author flex min-h-12 items-center gap-2 mt-1 py-0.5 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand hover:opacity-80 transition cursor-pointer group"
              >
                <AuthorAvatar
                  name={report.authorName}
                  avatarUrl={report.authorAvatar}
                  sizeClassName="w-6 h-6"
                />
                <span className="text-2xs text-content-tertiary truncate group-hover:text-content-primary">
                  por <span className="font-semibold text-content-secondary group-hover:text-brand">{report.authorName || 'Cidadão'}</span>
                </span>
              </Link>
            ) : (
              <div className="feed-card-author flex items-center gap-2 mt-3 py-0.5 min-w-0">
                <AuthorAvatar
                  name={report.authorName}
                  avatarUrl={report.authorAvatar}
                  sizeClassName="w-6 h-6"
                />
                <span className="text-2xs text-content-tertiary truncate">
                  por {report.authorName || 'Cidadão'}
                </span>
              </div>
            )
          )}


          {/* Alvos de 48 px; apoiar tem rótulo e estado para explicar a ação. */}
          <div className="feed-card-actions mt-auto pt-3 flex flex-wrap items-center justify-between gap-1">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleUpvote?.(report.id)}
                aria-label="Apoiar bronca"
                aria-pressed={report.user_has_upvoted}
                className={`feed-card-action ${
                  report.user_has_upvoted
                    ? 'text-brand'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <Icon name="support" size={19} />
                <span>{report.user_has_upvoted ? 'Apoiado' : 'Apoiar'}</span>
                {report.upvotes > 0 && <span className="tabular-nums">{report.upvotes}</span>}
              </button>

              {/* Abre a folha no proprio feed: ir para a pagina de detalhes so
                  para ler dois comentarios custava a posicao do scroll. */}
              <button
                type="button"
                onClick={() => {
                  if (!isDesktop) {
                    setCommentsOpen(true);
                    return;
                  }
                  if (!user) {
                    navigate('/login', { state: { from: { pathname: '/feed' } } });
                    return;
                  }
                  setCommentFocusRequest((request) => request + 1);
                }}
                aria-label={isDesktop ? 'Escrever comentário' : 'Ver comentários'}
                className="feed-card-action text-content-secondary hover:text-content-primary"
              >
                <Icon name="comment" size={19} />
                {commentsCount > 0 && <span className="tabular-nums">{commentsCount}</span>}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={sharingStory}
                    aria-label="Compartilhar"
                    aria-busy={sharingStory}
                    className="feed-card-action text-content-secondary hover:text-content-primary disabled:opacity-60"
                  >
                    {sharingStory ? (
                      <span className="block w-[19px] h-[19px] rounded-full border-2 border-current border-t-transparent animate-spin" />
                    ) : (
                      <Icon name="share" size={19} />
                    )}
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="start" className="w-56">
                  <DropdownMenuItem
                    className="gap-2 cursor-pointer"
                    onClick={handleCopyLink}
                  >
                    <Icon name="save" size={14} />
                    Copiar link da bronca
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className="gap-2 cursor-pointer"
                    onClick={handleShareToStory}
                  >
                    <Instagram size={14} />
                    {report.coverVideo && canShareToStory()
                      ? 'Enviar vídeo ao story'
                      : 'Gerar card para story'}
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    className="gap-2 cursor-pointer"
                    onClick={shareLink}
                  >
                    <Icon name="share" size={14} />
                    Mais opções…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <button
              type="button"
              onClick={handleBookmark}
              aria-label={localFav ? 'Remover das salvas' : 'Salvar bronca'}
              aria-pressed={localFav}
              className={`feed-card-action ${
                localFav
                  ? 'text-brand'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              <Icon name="save" size={19} /><span>{localFav ? 'Salva' : 'Salvar'}</span>
            </button>
          </div>

          <FeedCommentsSheet
            open={commentsOpen}
            onOpenChange={setCommentsOpen}
            reportId={report.id}
            reportTitle={report.title}
            onCountChange={setCommentsCount}
            inlineOnDesktop={commentFocusRequest > 0}
            focusRequest={commentFocusRequest}
          />

          {/* O sinal de comunidade ja era calculado em computeSignals mas o card
              nao mostrava — e ele que da a dimensao de quanta gente esta junto. */}
          {signals.community && (
            <p className="feed-card-community mt-3 text-2xs text-brand font-medium">{signals.community}</p>
          )}

          {(report.address || report.distanceMeters != null) && (
            <div className="feed-card-location flex items-start gap-1 mt-1.5 text-2xs text-content-secondary">
              <Icon name="location" size={12} className="flex-shrink-0 mt-0.5 text-content-tertiary" />
              <span className="line-clamp-1">
                {report.address}
                {report.distanceMeters != null && (
                  <>
                    {report.address && ' · '}
                    <span className="font-semibold text-content-primary whitespace-nowrap">
                      {formatDistance(report.distanceMeters)}
                    </span>
                  </>
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {isActive && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!user) {
              navigate('/login', { state: { from: `/bronca/${report.id}`, openUpdateModal: true } });
              return;
            }
            // Quem hospeda o modal e o FeedPage: um so modal para a lista
            // inteira, e fora da arvore do card (que tem transform e prenderia
            // o position:fixed do modal ao proprio card).
            onRequestUpdate?.(report);
          }}
          className="feed-card-update w-full min-h-12 flex items-center gap-2.5 mx-3 mb-3 px-3 py-2.5 rounded-xl bg-brand-subtleBg text-brand-subtleFg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand transition-opacity hover:opacity-90 group"
          style={{ width: 'calc(100% - 1.5rem)' }}
        >
          <Icon name="trombone" size={16} className="flex-shrink-0" />
          <p className="flex-1 text-left text-xs leading-snug min-w-0">
            <span className="font-bold">Esteve no local?</span>{' '}
            <span className="opacity-80">Informe o que viu</span>
          </p>
          <Icon
            name="chevronright"
            size={14}
            className="flex-shrink-0 group-hover:translate-x-0.5 transition-transform"
          />
        </button>
      )}

    </article>
  );
};

// Re-renderiza somente quando os campos exibidos mudam.
export default React.memo(FeedCard, (prev, next) =>
  prev.report.id === next.report.id &&
  prev.report.status === next.report.status &&
  prev.report.upvotes === next.report.upvotes &&
  prev.report.comments_count === next.report.comments_count &&
  prev.report.user_has_upvoted === next.report.user_has_upvoted &&
  prev.report.is_favorited === next.report.is_favorited &&
  prev.report.coverImage === next.report.coverImage &&
  // coverVideo decide entre o layout de video e o horizontal.
  prev.report.coverVideo === next.report.coverVideo &&
  prev.isNew === next.isNew &&
  prev.index === next.index
);

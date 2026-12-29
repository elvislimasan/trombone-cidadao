import { useState, useCallback, useRef, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { categoryEmoji } from '@/design-system/icons';

const PAGE_SIZE = 10;
const SLOW_LOAD_MS = 4500;
const SLOW_MORE_MS = 6500;
// Raio de "perto de mim". 15 km cobre uma cidade media inteira e ainda exclui
// municipios vizinhos — sem recorte, uma regiao com poucas broncas devolveria
// resultados a centenas de km sob o rotulo "perto".
const NEARBY_RADIUS_M = 15000;

// Emojis vem do design system: a lista estava duplicada aqui e no mapa, e as
// duas copias ja divergiram (o mapa nao tinha 'vazamento-de-agua' nem
// 'seguranca').

const errorToMessage = (err) => {
  if (!err) return 'Não foi possível carregar. Tente novamente.';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
  }

  const message =
    typeof err === 'string'
      ? err
      : err?.message || err?.error_description || String(err);

  if (/timeout|timed out|aborterror/i.test(message)) {
    return 'A conexão demorou demais. Tente novamente.';
  }
  if (/failed to fetch|networkerror|load failed|fetch/i.test(message)) {
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  }

  return message || 'Não foi possível carregar. Tente novamente.';
};

const normalizeError = (err) => ({
  message: errorToMessage(err),
  code: err?.code ?? null,
});

export function useFeed(tab = 'recent', cityId = null, userCoords = null) {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState(null);
  const [isSlow, setIsSlow] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const [isSlowMore, setIsSlowMore] = useState(false);
  const pageRef = useRef(0);
  const requestVersion = useRef(0);
  const slowTimerRef = useRef(null);
  const slowMoreTimerRef = useRef(null);

  const buildPage = useCallback(
    async (page) => {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // "Perto de mim" resolve a ordem no banco (indice GiST) e devolve so os
      // ids + distancia. Hidratamos com o mesmo select das outras abas para nao
      // duplicar a projecao — e reordenamos no cliente porque o `in` do
      // Postgres nao preserva a ordem da lista.
      let distanceById = null;
      let nearbyIds = null;
      if (tab === 'nearby') {
        if (!userCoords) return [];

        const { data: near, error: nearErr } = await supabase.rpc('reports_nearby', {
          user_lat: userCoords.lat,
          user_lng: userCoords.lng,
          radius_meters: NEARBY_RADIUS_M,
          city_filter: cityId ?? null,
          page_size: PAGE_SIZE,
          page_offset: from,
        });
        if (nearErr) throw nearErr;

        nearbyIds = (near || []).map((r) => r.id);
        if (nearbyIds.length === 0) return [];
        distanceById = new Map(
          (near || []).map((r) => [r.id, Number(r.distance_meters)])
        );
      }

      let q = supabase
        .from('reports')
        .select(
          `
          id, title, description, status, created_at, address,
          category_id, is_recurrent, author_id, views, is_anonymous,
          category:categories(name, icon),
          city:cities(name, states(uf)),
          upvotes:signatures(count),
          comments_count:comments(count),
          report_media(url, type),
          author:profiles!author_id(name, avatar_url, username, public_profile_enabled)
        `
        )
        .eq('moderation_status', 'approved')
        .neq('status', 'duplicate');

      // Na aba nearby o range/ordem ja vieram da RPC; aqui so buscamos os ids.
      if (nearbyIds) {
        q = q.in('id', nearbyIds);
      } else {
        q = q.range(from, to);
      }

      if (cityId !== null && cityId !== undefined) {
        q = q.eq('city_id', cityId);
      }

      if (tab === 'nearby') {
        q = q.in('status', ['pending', 'in-progress']);
      } else if (tab === 'resolved') {
        q = q.eq('status', 'resolved').order('created_at', { ascending: false });
      } else if (tab === 'trending') {
        q = q
          .in('status', ['pending', 'in-progress'])
          .order('views', { ascending: false })
          .order('created_at', { ascending: false });
      } else {
        // recent: all active broncas
        q = q
          .in('status', ['pending', 'in-progress'])
          .order('created_at', { ascending: false });
      }

      let { data, error } = await q;
      // A projeção completa incorpora perfis e contagens. Se uma dessas relações
      // não puder ser lida por visitantes, mantenha a lista pública disponível.
      if (error && !user) {
        let fallback = supabase.from('reports')
          .select('id,title,description,status,created_at,address,category_id,is_recurrent,author_id,views,is_anonymous')
          .eq('moderation_status', 'approved').neq('status', 'duplicate');
        fallback = nearbyIds ? fallback.in('id', nearbyIds) : fallback.range(from, to);
        if (cityId !== null && cityId !== undefined) fallback = fallback.eq('city_id', cityId);
        if (tab === 'nearby') fallback = fallback.in('status', ['pending', 'in-progress']);
        else if (tab === 'resolved') fallback = fallback.eq('status', 'resolved').order('created_at', { ascending: false });
        else if (tab === 'trending') fallback = fallback.in('status', ['pending', 'in-progress']).order('views', { ascending: false }).order('created_at', { ascending: false });
        else fallback = fallback.in('status', ['pending', 'in-progress']).order('created_at', { ascending: false });
        const retry = await fallback;
        if (!retry.error) { data = retry.data; error = null; }
      }
      if (error) throw error;

      const items = data || [];
      const ids = items.map((r) => r.id);
      let upvoted = new Set();
      let favorites = new Set();

      if (user && ids.length > 0) {
        const [uRes, fRes] = await Promise.all([
          supabase
            .from('signatures')
            .select('report_id')
            .eq('user_id', user.id)
            .in('report_id', ids),
          supabase
            .from('favorite_reports')
            .select('report_id')
            .eq('user_id', user.id)
            .in('report_id', ids),
        ]);
        upvoted = new Set((uRes.data || []).map((r) => r.report_id));
        favorites = new Set((fRes.data || []).map((r) => r.report_id));
      }

      const mapped = items.map((r) => {
        const catName = r.category?.name || r.category_id || '';
        const isAnonymous = Boolean(r.is_anonymous);
        return {
          id: r.id,
          distanceMeters: distanceById?.get(r.id) ?? null,
          title: r.title,
          description: r.description,
          status: r.status,
          created_at: r.created_at,
          address: r.address,
          category_id: r.category_id,
          is_recurrent: r.is_recurrent,
          views: Number(r.views ?? 0),
          is_anonymous: isAnonymous,
          categoryName: catName,
          categoryIcon: r.category?.icon || '',
          categoryEmoji: categoryEmoji(catName),
          coverImage:
            (r.report_media || []).find((m) => m.type === 'photo')?.url || null,
          coverVideo:
            (r.report_media || []).find((m) => m.type === 'video')?.url || null,
          upvotes: Number(r.upvotes?.[0]?.count ?? 0),
          comments_count: Number(r.comments_count?.[0]?.count ?? 0),
          user_has_upvoted: upvoted.has(r.id),
          is_favorited: favorites.has(r.id),
          authorName: isAnonymous ? 'Anônimo' : r.author?.name || 'Cidadão',
          authorAvatar: isAnonymous ? null : r.author?.avatar_url || null,
          authorUsername: !isAnonymous && r.author?.public_profile_enabled ? r.author?.username : null,
        };

      });

      // Restaura a ordem por distancia: o `in` acima devolve na ordem do banco.
      if (nearbyIds) {
        const rank = new Map(nearbyIds.map((id, i) => [id, i]));
        mapped.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
      }

      return mapped;
    },
    [tab, cityId, user, userCoords]
  );

  const loadInitial = useCallback(({ preserve = false } = {}) => {
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setIsSlow(false);
    setLoadMoreError(null);
    setIsSlowMore(false);
    if (!preserve) setReports([]);
    setHasMore(true);
    pageRef.current = 0;

    if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    if (slowMoreTimerRef.current) clearTimeout(slowMoreTimerRef.current);
    slowMoreTimerRef.current = null;
    slowTimerRef.current = setTimeout(() => {
      if (version === requestVersion.current) setIsSlow(true);
    }, SLOW_LOAD_MS);

    buildPage(0)
      .then((items) => {
        if (version !== requestVersion.current) return;
        const sorted =
          tab === 'trending'
            ? [...items].sort((a, b) => {
                const aScore = a.views || 0;
                const bScore = b.views || 0;
                if (bScore !== aScore) return bScore - aScore;
                return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
              })
            : items;
        setReports(sorted);
        setHasMore(items.length === PAGE_SIZE);
        pageRef.current = 1;
      })
      .catch((err) => {
        if (version !== requestVersion.current) return;
        setError(normalizeError(err));
      })
      .finally(() => {
        if (version !== requestVersion.current) return;
        if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
        setIsSlow(false);
        setLoading(false);
      });
  }, [buildPage]);

  // Reload when tab or user changes
  useEffect(() => {
    loadInitial();
    return () => {
      requestVersion.current += 1;
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      if (slowMoreTimerRef.current) clearTimeout(slowMoreTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, cityId, user?.id, userCoords?.lat, userCoords?.lng]);

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    const version = requestVersion.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    setIsSlowMore(false);

    if (slowMoreTimerRef.current) clearTimeout(slowMoreTimerRef.current);
    slowMoreTimerRef.current = setTimeout(() => {
      if (version === requestVersion.current) setIsSlowMore(true);
    }, SLOW_MORE_MS);

    buildPage(pageRef.current)
      .then((items) => {
        if (version !== requestVersion.current) return;
        const next =
          tab === 'trending'
            ? [...items].sort((a, b) => {
                const aScore = a.views || 0;
                const bScore = b.views || 0;
                if (bScore !== aScore) return bScore - aScore;
                return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
              })
            : items;
        setReports((prev) => [...prev, ...next]);
        setHasMore(items.length === PAGE_SIZE);
        pageRef.current += 1;
      })
      .catch((err) => {
        if (version !== requestVersion.current) return;
        setLoadMoreError(normalizeError(err));
      })
      .finally(() => {
        if (version !== requestVersion.current) return;
        if (slowMoreTimerRef.current) clearTimeout(slowMoreTimerRef.current);
        slowMoreTimerRef.current = null;
        setIsSlowMore(false);
        setLoadingMore(false);
      });
  }, [buildPage, loadingMore, hasMore]);

  const toggleUpvote = useCallback(
    async (reportId) => {
      if (!user) return;

      let wasUpvoted = false;
      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          wasUpvoted = r.user_has_upvoted;
          return {
            ...r,
            user_has_upvoted: !wasUpvoted,
            upvotes: wasUpvoted
              ? Math.max(0, r.upvotes - 1)
              : r.upvotes + 1,
          };
        })
      );

      try {
        if (wasUpvoted) {
          await supabase
            .from('signatures')
            .delete()
            .eq('user_id', user.id)
            .eq('report_id', reportId);
        } else {
          await supabase.from('signatures').upsert(
            { user_id: user.id, report_id: reportId },
            { onConflict: 'user_id,report_id' }
          );
        }
      } catch {
        // Revert optimistic update
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  user_has_upvoted: wasUpvoted,
                  upvotes: wasUpvoted
                    ? r.upvotes + 1
                    : Math.max(0, r.upvotes - 1),
                }
              : r
          )
        );
      }
    },
    [user]
  );

  return {
    reports,
    loading,
    loadingMore,
    hasMore,
    error,
    isSlow,
    loadMoreError,
    isSlowMore,
    loadMore,
    refresh: loadInitial,
    toggleUpvote,
  };
}

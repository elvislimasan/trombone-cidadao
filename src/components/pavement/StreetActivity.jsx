import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';

const labels = {
  report_new: ['Bronca nova', 'Broncas novas'],
  report_resolved: ['Bronca resolvida', 'Broncas resolvidas'],
  work_schedule: ['Prazo de obra alterado', 'Prazos de obra alterados'],
  work_update: ['Obra atualizada', 'Obras atualizadas'],
  city_alert: ['Alerta atualizado', 'Alertas atualizados'],
};
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

export default function StreetActivity({ streetId }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const weekly = params.get('atividade') === 'semana';
  const storageKey = `street-activity:${streetId}`;
  const [lastVisit] = useState(() => {
    try {
      const value = localStorage.getItem(storageKey);
      return value && Number.isFinite(Date.parse(value)) ? value : null;
    } catch {
      return null;
    }
  });
  const since = weekly ? null : lastVisit;
  const { user } = useAuth();
  const userId = user?.id;
  const [request, setRequest] = useState(null);
  const [revision, setRevision] = useState(0);
  const [subscription, setSubscription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [subscriptionMessage, setSubscriptionMessage] = useState('');
  const enabled = subscription?.userId === userId ? subscription?.enabled : null;

  useEffect(() => {
    let active = true;
    supabase.rpc('street_activity', { p_street: streetId, p_since: since })
      .then(({ data, error }) => {
        if (!active) return;
        setRequest({ since, revision, data, error });
        if (!error && data?.through) {
          try { localStorage.setItem(storageKey, data.through); } catch { /* Storage is optional. */ }
        }
      });
    return () => { active = false; };
  }, [streetId, since, storageKey, revision]);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    supabase.from('street_digest_subscriptions').select('street_id')
      .eq('user_id', userId).eq('street_id', streetId).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        setSubscription({ userId, enabled: error ? null : Boolean(data) });
        setSubscriptionMessage(error ? 'Não foi possível carregar a preferência de aviso.' : '');
      });
    return () => { active = false; };
  }, [userId, streetId]);

  useEffect(() => {
    if (location.hash === '#atividade-da-rua') {
      document.getElementById('atividade-da-rua')?.scrollIntoView({ block: 'start' });
    }
  }, [location.hash]);

  const changeSubscription = async () => {
    setSaving(true);
    setSubscriptionMessage('');
    try {
      const { data, error } = await supabase.rpc('set_street_digest', { p_street: streetId, p_enabled: !enabled });
      if (error) throw error;
      setSubscription({ userId, enabled: data });
      setSubscriptionMessage(data ? 'Aviso semanal ativado.' : 'Aviso semanal desativado.');
    } catch (error) {
      setSubscriptionMessage(error.message === 'O aviso semanal está indisponível neste momento.'
        ? error.message : 'Não foi possível salvar a preferência. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const current = request?.since === since && request.revision === revision ? request : null;
  const activity = current?.data;
  const formatDate = value => date.format(new Date(value));
  if (weekly) params.delete('atividade');
  else params.set('atividade', 'semana');
  return (
    <section id="atividade-da-rua" className="scroll-mt-32 rounded-2xl border border-edge-subtle bg-surface-raised p-4 sm:scroll-mt-24 sm:p-5" aria-labelledby="street-activity-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="street-activity-heading" className="flex items-center gap-2 font-bold text-content-primary">
          <CalendarClock className="h-5 w-5 text-brand" aria-hidden="true" /> O que mudou por aqui?
        </h3>
        {userId ? <Button size="sm" variant="outline" className="min-h-11 gap-2" aria-pressed={enabled === true} disabled={saving || enabled == null} onClick={changeSubscription}>
          <Bell className="h-4 w-4" aria-hidden="true" />{enabled ? 'Aviso semanal ativo' : 'Receber aviso semanal'}
        </Button> : <Button asChild size="sm" variant="outline" className="min-h-11 gap-2">
          <Link to="/login" state={{ from: { pathname: location.pathname, search: location.search, hash: '#atividade-da-rua' } }}>
            <Bell className="h-4 w-4" aria-hidden="true" />Receber aviso semanal
          </Link>
        </Button>}
      </div>
      <p className="text-sm text-content-secondary" role="status">{subscriptionMessage}</p>
      {!current && <p className="mt-2 text-sm text-content-secondary" role="status">Carregando novidades…</p>}
      {current?.error && <div className="mt-2 text-sm text-content-secondary" role="status">
        Não foi possível carregar as novidades. <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button>
      </div>}
      {activity && <>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
          <p className="text-sm text-content-secondary">
            {since ? `Desde ${formatDate(activity.since)}` : 'Últimos 7 dias'}
            {activity.approximate ? ' · Broncas e obras próximas à rua' : ''}
          </p>
          {lastVisit && <Link className="flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline"
            to={{ search: params.toString(), hash: '#atividade-da-rua' }} preventScrollReset>
            {weekly ? 'Ver desde a última visita' : 'Ver últimos 7 dias'}
          </Link>}
        </div>
        {activity.total === 0 ? <p className="mt-3 text-sm text-content-secondary">Sem mudanças registradas neste período.</p> : <>
          <ul className="mt-3 flex flex-wrap gap-2">
            {Object.entries(labels).filter(([kind]) => activity.counts[kind]).map(([kind, [singular, plural]]) => (
              <li key={kind} className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-semibold text-content-primary">
                {activity.counts[kind]} {activity.counts[kind] === 1 ? singular : plural}
              </li>
            ))}
          </ul>
          <details className="mt-2" open={weekly || undefined}>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-brand">Ver mudanças</summary>
            {activity.total > activity.items.length && <p className="mb-2 text-sm text-content-secondary">Exibindo as {activity.items.length} mais recentes.</p>}
            <ul className="divide-y divide-edge-subtle">
              {activity.items.map(item => <li key={`${item.kind}:${item.href}`}>
                <Link to={item.href} className="block min-h-11 py-2 text-sm hover:underline">
                  <span className="block break-words font-semibold">{item.title}</span>
                  <span className="text-xs text-content-secondary">{labels[item.kind][0]} · {formatDate(item.at)}</span>
                </Link>
              </li>)}
            </ul>
          </details>
        </>}
      </>}
    </section>
  );
}

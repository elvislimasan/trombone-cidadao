import { useEffect, useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';

export default function LegislativeMatterFollow({ cityId, matterId }) {
  const { user } = useAuth();
  const location = useLocation();
  const userId = user?.id;
  const [subscription, setSubscription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const following = subscription?.userId === userId ? subscription?.following : null;

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    supabase.rpc('legislative_matter_follow', { p_city: cityId, p_matter: matterId }).then(({ data, error }) => {
      if (!active) return;
      setSubscription({ userId, following: error ? null : data });
      setMessage(error ? 'Não foi possível consultar o acompanhamento.' : '');
    });
    return () => { active = false; };
  }, [cityId, matterId, userId]);

  const toggle = async () => {
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('legislative_matter_follow', {
        p_city: cityId, p_matter: matterId, p_follow: !following,
      });
      if (error) throw error;
      setSubscription({ userId, following: data });
      setMessage(data ? 'Você receberá avisos sobre atualizações desta proposta.' : 'Acompanhamento desativado.');
    } catch {
      setMessage('Não foi possível salvar o acompanhamento. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  if (!userId) return <Button asChild variant="outline" className="min-h-11 gap-2">
    <Link to="/login" state={{ from: { pathname: location.pathname, search: location.search, hash: location.hash } }}>
      <Bell size={16} aria-hidden="true" /> Seguir proposta
    </Link>
  </Button>;

  const Icon = following ? BellRing : Bell;
  return <div className="inline-flex flex-col items-start">
    <Button variant="outline" className="min-h-11 gap-2" onClick={toggle} disabled={saving || following == null} aria-pressed={following === true}>
      <Icon size={16} aria-hidden="true" />{following ? 'Seguindo proposta' : 'Seguir proposta'}
    </Button>
    {message && <p role="status" className="mt-1 text-xs text-content-secondary">{message}</p>}
  </div>;
}

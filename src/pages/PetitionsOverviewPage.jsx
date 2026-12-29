import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowRight, FileSignature, Heart, Plus, Search, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { getNextSignatureGoal } from '@/lib/utils';
import DonationModal from '@/components/DonationModal';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { showAppError } from '@/lib/appError';
import './petitions-overview.css';

const PAGE_SIZE = 6;
const number = new Intl.NumberFormat('pt-BR');
const normalize = (value) => (value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const recentFirst = (a, b) => new Date(b.created_at) - new Date(a.created_at);
const sorters = {
  recent: recentFirst,
  popular: (a, b) => b.signatureCount - a.signatureCount || recentFirst(a, b),
  almost_there: (a, b) => b.progress - a.progress || recentFirst(a, b),
};

function petitionSummary(description) {
  const content = document.createElement('template');
  content.innerHTML = (description || '').replace(/<(?:br\b[^>]*|\/(?:p|div|li|h[1-6]))>/gi, ' ');
  content.content.querySelectorAll('script, style').forEach((element) => element.remove());
  return content.content.textContent.replace(/\s+/g, ' ').trim();
}

function CampaignCard({ petition, featured }) {
  const [imageFailed, setImageFailed] = useState(false);
  const { signatureCount, dynamicGoal } = petition;
  return (
    <article className="campaign-card">
      <div className="campaign-card-cover">
        {petition.image_url && !imageFailed ? (
          <img src={petition.image_url} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
        ) : (
          <FileSignature size={38} aria-hidden="true" />
        )}
        {featured && <span className="campaign-featured">Em destaque</span>}
      </div>
      <div className="campaign-card-content">
        <h3>{petition.title}</h3>
        {petition.summary && <p className="campaign-description">{petition.summary}</p>}
        <div className="campaign-progress">
          <div className="campaign-progress-label">
            <strong>{number.format(signatureCount)} {signatureCount === 1 ? 'assinatura' : 'assinaturas'}</strong>
            <span>Meta de {number.format(dynamicGoal)}</span>
          </div>
          <progress max={dynamicGoal} value={signatureCount} aria-label={'Progresso de assinaturas de ' + petition.title} />
        </div>
        <Link className="campaign-card-link" to={'/abaixo-assinado/' + petition.id} aria-label={'Ver e assinar ' + petition.title}>
          Ver e assinar <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export default function PetitionsOverviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [petitions, setPetitions] = useState([]);
  const [victories, setVictories] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState('recent');
  const [page, setPage] = useState(1);
  const [showDonationModal, setShowDonationModal] = useState(false);

  const fetchPetitions = useCallback(async (signal) => {
    setLoading(true);
    setFailed(false);
    try {
      const [open, victory] = await Promise.all([
        supabase.from('petitions').select('id, title, description, image_url, goal, created_at, is_featured, featured_order, signatures:signatures(count)').eq('status', 'open').abortSignal(signal),
        supabase.from('petitions').select('id', { count: 'exact', head: true }).eq('status', 'victory').abortSignal(signal),
      ]);
      if (open.error) throw open.error;
      if (signal?.aborted) return;

      const campaigns = await Promise.all((open.data || []).map(async (petition) => {
        const { count, error } = await supabase.from('signatures').select('id', { count: 'exact', head: true })
          .eq('petition_id', petition.id).not('email', 'is', null).ilike('email', '%@%.%').abortSignal(signal);
        const signatureCount = !error && typeof count === 'number' ? count : petition.signatures?.[0]?.count || 0;
        const goal = Number(petition.goal);
        const dynamicGoal = getNextSignatureGoal(signatureCount, goal > 0 && Number.isFinite(goal) ? goal : 100);
        return { ...petition, signatureCount, dynamicGoal, progress: signatureCount / dynamicGoal, summary: petitionSummary(petition.description) };
      }));
      if (signal?.aborted) return;
      setPetitions(campaigns);
      setVictories(victory.error ? null : victory.count);
    } catch (error) {
      if (signal?.aborted) return;
      console.error('Erro ao carregar abaixo-assinados:', error);
      setFailed(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPetitions(controller.signal);
    return () => controller.abort();
  }, [fetchPetitions]);

  async function createPetition() {
    if (!user) {
      showAppError({ title: 'Login necessário', description: 'Entre na sua conta para criar um abaixo-assinado.', variant: 'destructive' });
      navigate('/login');
      return;
    }
    if (creating) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.from('petitions').insert({
        title: '', description: '', target: '', author_id: user.id, status: 'draft', goal: 100,
      }).select('id').single();
      if (error) throw error;
      navigate('/abaixo-assinado/' + data.id + '?edit=true');
    } catch (error) {
      console.error('Erro ao criar rascunho:', error);
      showAppError({ title: 'Erro ao criar', description: 'Não foi possível iniciar o abaixo-assinado.', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  }

  const query = normalize(search.trim());
  const results = petitions.filter((petition) => normalize(petition.title + ' ' + petition.summary).includes(query));
  const featured = petitions.filter((petition) => petition.is_featured).sort((a, b) =>
    (Number(a.featured_order) || 999) - (Number(b.featured_order) || 999) || recentFirst(a, b)
  )[0];
  results.sort(sorters[order]);
  if (!query && order === 'recent' && featured) {
    results.splice(results.indexOf(featured), 1);
    results.unshift(featured);
  }

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = results.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totalSignatures = petitions.reduce((sum, petition) => sum + petition.signatureCount, 0);

  function updateSearch(value) {
    setSearch(value);
    setPage(1);
  }

  return (
    <div className="page-shell-fluid petitions-page">
      <Helmet>
        <title>Abaixo-assinados | Trombone Cidadão</title>
        <meta name="description" content="Encontre, assine e compartilhe abaixo-assinados no Trombone Cidadão." />
      </Helmet>

      <header className="petitions-heading">
        <h1>Abaixo-assinados</h1>
        <Button
          type="button"
          className="h-11 shrink-0 gap-1.5 rounded-lg px-3 font-semibold sm:px-4"
          onClick={createPetition}
          disabled={creating}
        >
          <Plus size={17} aria-hidden="true" />
          {creating ? 'Criando…' : <span>Criar<span className="sr-only sm:not-sr-only"> abaixo-assinado</span></span>}
        </Button>
      </header>

      {!loading && !failed && (
        <dl className="petitions-stats">
          <div><dt>Causas abertas</dt><dd>{number.format(petitions.length)}</dd></div>
          <div><dt>Assinaturas nas causas abertas</dt><dd>{number.format(totalSignatures)}</dd></div>
          {victories !== null && <div><dt>Vitórias</dt><dd>{number.format(victories)}</dd></div>}
        </dl>
      )}

      <section aria-labelledby="campaigns-title" className="petitions-catalog">
        <h2 id="campaigns-title">Causas em aberto</h2>
        <div className="petitions-toolbar">
          <div className="petitions-search">
            <Search size={18} aria-hidden="true" />
            <Input type="search" aria-label="Buscar abaixo-assinados" placeholder="Buscar abaixo-assinados" value={search} onChange={(event) => updateSearch(event.target.value)} />
            {search && <button type="button" aria-label="Limpar busca" onClick={(event) => {
              updateSearch('');
              event.currentTarget.parentElement.querySelector('input').focus();
            }}><X size={17} aria-hidden="true" /></button>}
          </div>
          <div className="petitions-sort">
            <label htmlFor="petition-sort">Ordenar por</label>
            <select id="petition-sort" value={order} onChange={(event) => { setOrder(event.target.value); setPage(1); }}>
              <option value="recent">Mais recentes</option>
              <option value="popular">Mais assinadas</option>
              <option value="almost_there">Mais perto da meta</option>
            </select>
          </div>
        </div>

        {loading ? (
          <>
            <p className="sr-only" role="status">Carregando abaixo-assinados</p>
            <div className="campaign-grid" aria-hidden="true">
              {Array.from({ length: PAGE_SIZE }, (_, index) => <Skeleton key={index} className="min-h-72 rounded-2xl" />)}
            </div>
          </>
        ) : failed ? (
          <div className="petitions-empty">
            <p role="alert">Não foi possível carregar os abaixo-assinados.</p>
            <Button variant="outline" onClick={() => fetchPetitions(new AbortController().signal)}>Tentar novamente</Button>
          </div>
        ) : visible.length ? (
          <>
            <p className="sr-only" role="status">{results.length} {results.length === 1 ? 'causa encontrada' : 'causas encontradas'}. Página {currentPage} de {totalPages}.</p>
            <div className="campaign-grid">
              {visible.map((petition) => <CampaignCard key={petition.id} petition={petition} featured={petition.id === featured?.id} />)}
            </div>
            {totalPages > 1 && (
              <nav className="petitions-pagination" aria-label="Paginação dos abaixo-assinados">
                <Button variant="outline" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}>Anterior</Button>
                <span>{currentPage} de {totalPages}</span>
                <Button variant="outline" onClick={() => setPage(currentPage + 1)} disabled={currentPage === totalPages}>Próxima</Button>
              </nav>
            )}
          </>
        ) : (
          <div className="petitions-empty">
            <p role="status">{query ? 'Nenhum abaixo-assinado corresponde à busca.' : 'Nenhum abaixo-assinado em aberto.'}</p>
            {query && <Button variant="outline" onClick={() => updateSearch('')}>Limpar busca</Button>}
          </div>
        )}
      </section>

      <div className="petitions-secondary">
        <details>
          <summary>Como funciona?</summary>
          <p>Crie ou assine uma causa, compartilhe com a comunidade e acompanhe o progresso na página do abaixo-assinado.</p>
        </details>
        <div className="flex flex-wrap items-center gap-2">
          {!user && <><Button variant="ghost" asChild><Link to="/cadastro">Criar conta</Link></Button><Button variant="ghost" asChild><Link to="/login">Entrar</Link></Button></>}
          <Button variant="outline" onClick={() => setShowDonationModal(true)}><Heart size={17} aria-hidden="true" className="mr-2" /> Apoiar a plataforma</Button>
        </div>
      </div>

      <DonationModal isOpen={showDonationModal} onClose={() => setShowDonationModal(false)} initialAmount={20} />
    </div>
  );
}

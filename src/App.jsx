import ExecutorPanelPage from '@/pages/ExecutorPanelPage';
import OperationPipaPage from '@/pages/OperationPipaPage';
import PipaDriverPage from '@/pages/PipaDriverPage';
import ExecutorOrderPage from '@/pages/ExecutorOrderPage';
import ExecutorStatsPage from '@/pages/ExecutorStatsPage';
import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { legacyGuideRoute } from '@/lib/legacyGuideRoute';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import { LocalNotifications } from '@capacitor/local-notifications';
import { FileOpener } from '@capacitor-community/file-opener';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import BottomNav from '@/components/BottomNav';
import ExplorePage from '@/pages/ExplorePage';
import ReportSubmissionNotice from '@/components/ReportSubmissionNotice';
import AnonymousReportTrackingPage from '@/pages/AnonymousReportTrackingPage';
import AppDownloadBanner from '@/components/AppDownloadBanner';
import IosAppUpdateNotice from '@/components/IosAppUpdateNotice';
import HomePage from '@/pages/HomePage';
import AboutPage from '@/pages/AboutPage';
import StatsPage from '@/pages/StatsPage';
import ProfilePage from '@/pages/ProfilePage';
import PublicWorksPage from '@/pages/PublicWorksPage';
import RentalPropertyDetailsPage from '@/pages/RentalPropertyDetailsPage';
import RentalPropertiesPage from '@/pages/RentalPropertiesPage';
import PavementMapPage from '@/pages/PavementMapPage';
import ArborizationMapPage from '@/pages/ArborizationMapPage';
import AdoptTreePage from '@/pages/AdoptTreePage';
import TreePage from '@/pages/TreePage';
import PavementStreetPage from '@/pages/PavementStreetPage';
import CouncilorProfilePage from '@/pages/CouncilorProfilePage';
import LegislativePage, { LegislativeEntry } from '@/pages/LegislativePage';
import ManageLegislativePage from '@/pages/admin/ManageLegislativePage';
import ManageMyCouncilorPage from '@/pages/ManageMyCouncilorPage';
import ServicesPage from '@/pages/ServicesPage';
import DirectoryDetailsPage from '@/pages/DirectoryDetailsPage';
import NewsPage from '@/pages/NewsPage';
import NewsDetailsPage from '@/pages/NewsDetailsPage';
import AdminPage from '@/pages/admin/AdminPage';
import ProfileSettingsPage from '@/pages/ProfileSettingsPage';
import TransportDetailsPage from '@/pages/TransportDetailsPage';
import TouristSpotDetailsPage from '@/pages/TouristSpotDetailsPage';
import ManageServicesPage from '@/pages/admin/ManageServicesPage';
import ManageNewsPage from '@/pages/admin/ManageNewsPage';
import EditorialPage from '@/pages/admin/EditorialPage';
import ManageWorksPage from '@/pages/admin/ManageWorksPage';
import ManageRentalPropertiesPage from '@/pages/admin/ManageRentalPropertiesPage';
import ManagePavementPage from '@/pages/admin/ManagePavementPage';
import ManageCouncilorsPage from '@/pages/admin/ManageCouncilorsPage';
import SiteSettingsPage from '@/pages/admin/SiteSettingsPage';
import ManageUsersPage from '@/pages/admin/ManageUsersPage';
import ManageCategoriesPage from '@/pages/admin/ManageCategoriesPage';
import ManageWorkOptionsPage from '@/pages/admin/ManageWorkOptionsPage';
import ManageReportsPage from '@/pages/admin/ManageReportsPage';
import ManagePetitionsPage from '@/pages/admin/ManagePetitionsPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import ReportPage from '@/pages/ReportPage';
import PetitionPage from '@/pages/PetitionPage';
import PetitionPageModern from '@/pages/PetitionPageModern';
import PetitionsOverviewPage from '@/pages/PetitionsOverviewPage';
import WorkDetailsPageProject from '@/pages/WorkDetailsPageProject';
import ModerationPage from '@/pages/admin/ModerationPage';
import AuditRequestsPage from '@/pages/admin/AuditRequestsPage';
import MetaComunitariaPage from '@/pages/MetaComunitariaPage';
import ManageCommunityGoalsPage from '@/pages/admin/ManageCommunityGoalsPage';
import ManageCampaignsPage from '@/pages/admin/ManageCampaignsPage';
import ColecaoPage from '@/pages/ColecaoPage';
import SensoriamentoPage from '@/pages/SensoriamentoPage';
import AssistEvaluationPage from '@/pages/admin/AssistEvaluationPage';
import AudienceAnalyticsPage from '@/pages/admin/AudienceAnalyticsPage';
import ChangePasswordPage from '@/pages/ChangePasswordPage';
import TermsOfUsePage from '@/pages/TermsOfUsePage';
import FavoritesPage from '@/pages/FavoritesPage';
import FavoriteWorksPage from '@/pages/FavoriteWorksPage';
import ContactPage from '@/pages/ContactPage';
import TrashPage from '@/pages/admin/TrashPage';
import MyPetitionsPage from '@/pages/MyPetitionsPage';
import NotificationPreferences from './pages/NotificationPreferences';
import DeleteAccountPage from './pages/DeleteAccountPage';
import { VideoProcessor } from '@/plugins/VideoProcessor';
import { isReservedUsername } from '@/lib/username';
import { UploadProvider } from '@/contexts/UploadContext';
import ReportMediaManager from '@/components/ReportMediaManager';
import HomePageImproved from './pages/HomePage-improved';
import MapPage from './pages/MapPage';
import MissionsPage from '@/pages/MissionsPage';
import PatrolRunPage from '@/pages/PatrolRunPage';
import AuditRunPage from '@/pages/AuditRunPage';
import PatrolPickPage from '@/pages/PatrolPickPage';
import PatrolDesktopUnavailablePage from '@/pages/PatrolDesktopUnavailablePage';
import RotaDoDiaPage from '@/pages/RotaDoDiaPage';
import MyPatrolsPage from '@/pages/MyPatrolsPage';
import TomPage from './pages/TomPage';
import { TomFloatingLink } from './components/tom/TomEntry';
import { tomEnabled, TOM_PATH } from './lib/tomPilot';
import HomeRouter from './pages/HomeRouter';
import FeedPage from '@/pages/FeedPage';
import NotFoundPage from '@/pages/NotFoundPage';
import SearchPage from '@/pages/SearchPage';
import AppLandingPage from '@/pages/AppLandingPage';
import MobileHeader from '@/components/MobileHeader';
import { MobileHeaderProvider } from '@/contexts/MobileHeaderContext';
import { NativeUIModeProvider, useNativeUIMode } from '@/contexts/NativeUIModeContext';
import NativePreferencesPage from '@/pages/NativePreferencesPage';
import AmbassadorPage from '@/pages/AmbassadorPage';
import ManageMastersPage from '@/pages/admin/ManageMastersPage';
import AmbassadorProfilePage from '@/pages/admin/AmbassadorProfilePage';
import CompleteProfilePage from '@/pages/CompleteProfilePage';
import { shouldCompleteProfile } from '@/lib/profileOnboarding';
import MunicipalAccountGate from '@/components/municipality/MunicipalAccountGate';
import AcceptInvitePage from '@/pages/AcceptInvitePage';
import BecomeAmbassadorPage from '@/pages/BecomeAmbassadorPage';
import PendingInviteBanner from '@/components/PendingInviteBanner';
import { usePermissions, PermissionsProvider } from '@/hooks/usePermissions';
import TerritorialPanelPage from '@/pages/TerritorialPanelPage';
import TreeAdoptionManagementPage from '@/pages/TreeAdoptionManagementPage';
import CommunityTreesPage from '@/pages/CommunityTreesPage';
import CommunityTreeRegistrationPage from '@/pages/CommunityTreeRegistrationPage';
import CommunityTreeProfilePage from '@/pages/CommunityTreeProfilePage';
import { TERRITORIAL_BASE, territorialEntryRedirect } from '@/lib/territorialAccess';
import ManagePermissionsPage from '@/pages/admin/ManagePermissionsPage';
import ManageAgencyChannelsPage from '@/pages/admin/ManageAgencyChannelsPage';
import ManageMunicipalitiesPage from '@/pages/admin/ManageMunicipalitiesPage';
import ManageCityIdentityPage from '@/pages/admin/ManageCityIdentityPage';
import OrgaoRelatorioPage from '@/pages/OrgaoRelatorioPage';
import MunicipalDemandsPage from '@/pages/MunicipalDemandsPage';
import MunicipalOverviewPage from '@/pages/MunicipalOverviewPage';
import MunicipalReportsPage from '@/pages/MunicipalReportsPage';
import MunicipalLightingPage from '@/pages/MunicipalLightingPage';
import MunicipalLightingStatsPage from '@/pages/MunicipalLightingStatsPage';
import ElectricianPanelPage from '@/pages/ElectricianPanelPage';
import ElectricianStatsPage from '@/pages/ElectricianStatsPage';
import ElectricianOrderPage from '@/pages/ElectricianOrderPage';
import ElectricianProfilePage from '@/pages/ElectricianProfilePage';
import ElectricianPatrolPage from '@/pages/ElectricianPatrolPage';
import MunicipalServiceSettingsPage from '@/pages/MunicipalServiceSettingsPage';
import MunicipalityAccessPage from '@/pages/MunicipalityAccessPage';
import MunicipalityInvitePage from '@/pages/MunicipalityInvitePage';
import MunicipalityRegisterPage from '@/pages/MunicipalityRegisterPage';
import MunicipalityTeamPage from '@/pages/MunicipalityTeamPage';
import MunicipalityLayout from '@/components/municipality/MunicipalityLayout';
import { notifyNative } from '@/lib/nativeNotification';
import AppFeedbackBanner from '@/components/AppFeedbackBanner';
import AgoraPage from '@/pages/AgoraPage';
import CityEventPage from '@/pages/CityEventPage';
import { useIsDesktopViewport } from '@/hooks/useIsDesktopViewport';
import { isPatrolBlockedOnDesktop } from '@/lib/patrolPlatform';
import AudienceTracker from '@/components/AudienceTracker';
import PublicProfilePage from '@/pages/PublicProfilePage';
import FollowingActivityPage from '@/pages/FollowingActivityPage';
import { shouldRedirectMunicipalityUser } from '@/lib/municipalityAccess';
import { isolatedOperationalShell, isPipaDriverPath, operationalLoginPath, operationalRedirect } from '@/lib/operationalAccess';

const SEO = () => {
  const location = useLocation();
  const siteName = import.meta.env.VITE_APP_NAME || "Trombone Cidadão";
  const defaultDescription = "Plataforma colaborativa para solicitação de serviços públicos. Registre, acompanhe e resolva as broncas da sua cidade.";
  
  // Base URL automática - detecta automaticamente o ambiente
  const getBaseUrl = () => {
    // 1. Prioridade: Variável de ambiente (configurada no Vercel)
    if (import.meta.env.VITE_APP_URL) {
      return import.meta.env.VITE_APP_URL.replace(/\/$/, '');
    }
    
    // 2. Se estiver no navegador, detectar automaticamente
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      
      // Se for localhost, usar localhost
      if (origin.includes('localhost')) {
        return origin;
      }
      // Se for Vercel (dev), usar Vercel
      if (origin.includes('trombone-cidadao.vercel.app') || origin.includes('vercel.app')) {
        return origin;
      }
      // Se for domínio de produção, usar produção
      if (origin.includes('trombonecidadao.com.br')) {
        return 'https://trombonecidadao.com.br';
      }
      // Fallback: usar a origem atual
      return origin;
    }
    
    // 3. Fallback final: produção
    return 'https://trombonecidadao.com.br';
  };
  
  const baseUrl = getBaseUrl();
  const defaultImage = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/site-media/shared/thumbnail.jpg`;
  
  let pageTitle = `${siteName} - Sua bronca tem voz!`;
  let pageDescription = defaultDescription;
  let pageImage = defaultImage;
  const canonicalUrl = `${baseUrl}${location.pathname}`;

  // IMPORTANTE: Se estiver em uma página de bronca ou perfil público, não definir og:image aqui
  // Deixa o SEO próprio da página definir a imagem e metadados corretos
  const shortUsername = location.pathname.match(/^\/([a-z0-9][a-z0-9._]{1,28}[a-z0-9])\/?$/i)?.[1] || '';
  const isCustomMetaPage = location.pathname.startsWith('/bronca/')
    || location.pathname.startsWith('/arborizacao/arvore/')
    || location.pathname.startsWith('/u/')
    || location.pathname.startsWith('/@')
    || location.pathname.startsWith('/guia-da-cidade')
    || location.pathname.startsWith('/share/guia')
    || Boolean(shortUsername && !isReservedUsername(shortUsername));

  // Customize titles and descriptions per route
  switch (location.pathname) {
    case '/sobre':
      pageTitle = `Sobre o ${siteName}`;
      pageDescription = `Saiba mais sobre o projeto ${siteName}, nossa missão, visão e como você pode colaborar para uma cidade melhor.`;
      break;
    case '/estatisticas':
      pageTitle = `Estatísticas - ${siteName}`;
      pageDescription = "Acompanhe em tempo real as estatísticas de solicitações, resoluções e o engajamento cívico na sua cidade.";
      break;
    case '/feed':
      pageTitle = `Feed da cidade - ${siteName}`;
      pageDescription = "Acompanhe os relatos mais recentes, as prioridades da comunidade e as broncas perto de você.";
      break;
    case '/obras-publicas':
      pageTitle = `Mapa de Obras Públicas - ${siteName}`;
      pageDescription = "Mapa interativo e informações sobre as obras públicas na sua cidade.";
      break;
    case '/mapa-pavimentacao':
      pageTitle = `Mapa de Pavimentação - ${siteName}`;
      pageDescription = "Consulte o status da pavimentação das ruas da sua cidade e acompanhe o progresso.";
      break;
    case '/mapa-arborizacao':
      pageTitle = `Mapa de Arborização - ${siteName}`;
      pageDescription = 'Conheça as árvores da cidade, suas espécies, estado de conservação e necessidades de manejo.';
      break;
    case '/noticias':
      pageTitle = `Notícias - ${siteName}`;
      pageDescription = "Fique por dentro das últimas notícias e atualizações relevantes para a sua cidade.";
      break;
    case '/favoritos':
      pageTitle = `Meus Favoritos - ${siteName}`;
      pageDescription = "Acompanhe as broncas que você marcou como favoritas.";
      break;
    case '/contato':
      pageTitle = `Contato - ${siteName}`;
      pageDescription = "Entre em contato com a equipe do Trombone Cidadão. Envie sua mensagem ou fale conosco pelo WhatsApp.";
      break;
    case '/admin':
      pageTitle = `Painel Administrativo - ${siteName}`;
      pageDescription = "Painel administrativo para gerenciamento da plataforma.";
      break;
    default:
      break;
  }

  return (
    <Helmet>
      {/* Meta Tags Básicas */}
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <link rel="canonical" href={canonicalUrl} />
      
      {/* Favicons e manifest ficam no head estático do index.html, em todas as rotas. */}
      <meta name="theme-color" content="#dc2626" />
      
      {/* Open Graph Meta Tags */}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:site_name" content={siteName} />
      {/* IMPORTANTE: Só definir og:image se NÃO for página de bronca ou perfil público */}
      {!isCustomMetaPage && <meta property="og:image" content={pageImage} />}
      {!isCustomMetaPage && <meta property="og:image:width" content="1200" />}
      {!isCustomMetaPage && <meta property="og:image:height" content="600" />}
      {!isCustomMetaPage && <meta property="og:image:type" content="image/jpeg" />}
      {!isCustomMetaPage && <meta property="og:image:alt" content={`Imagem do ${siteName}`} />}
      <meta property="og:locale" content="pt_BR" />
      
      {/* Twitter Card Meta Tags */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      {/* IMPORTANTE: NÃO definir twitter:image aqui se for página customizada */}
      {!isCustomMetaPage && <meta name="twitter:image" content={pageImage} />}
      {!isCustomMetaPage && <meta name="twitter:image:alt" content={`Imagem do ${siteName}`} />}

    </Helmet>
  );
};

const PrivateRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="flex justify-center items-center h-screen">Carregando...</div>;
  if (!user) {
    return <Navigate to={operationalLoginPath(location.pathname)} replace state={{ from: location }} />;
  }
  if (shouldCompleteProfile({ user, loading, pathname: location.pathname })) {
    return <Navigate to="/completar-cadastro" replace state={{ from: location }} />;
  }
  return children;
};

// Redireciona preservando a query: `<Navigate to="/mapa">` sozinho a
// descartaria, e com ela iriam embora o `?criar_bronca=1` do retorno do login e
// o `?rua=` do atalho de Minha Rua.
const ParaOMapaDeBroncas = () => {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/mapa', search }} replace />;
};

const LegacyGuideRedirect = () => {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={legacyGuideRoute({ pathname, search, hash })} replace />;
};

// O antigo painel pessoal agora faz parte de /perfil. Preservamos a query para
// links antigos de notificações que abrem uma bronca específica.
const LegacyUserDashboardRedirect = () => {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/perfil', search }} replace />;
};

const AdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="flex justify-center items-center h-screen">Carregando...</div>;
  return user && (user.is_admin || user.is_master)
    ? children
    : (
      <Navigate
        to={user ? '/' : '/login'}
        replace
        state={!user ? { from: location } : undefined}
      />
    );
};

const AmbassadorOrAdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="flex justify-center items-center h-screen">Carregando...</div>;
  const allowed = user && (user.is_admin || user.is_master || user.is_ambassador);
  return allowed
    ? children
    : <Navigate to={user ? '/' : '/login'} replace state={!user ? { from: location } : undefined} />;
};

const MasterRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="flex justify-center items-center h-screen">Carregando...</div>;
  return user?.is_master
    ? children
    : <Navigate to={user ? '/' : '/login'} replace state={!user ? { from: location } : undefined} />;
};

// Camada de permissão por módulo sobre o guard de papel: o papel continua
// sendo pré-requisito, e a permissão (painel /admin/permissoes) pode revogar
// o acesso de escrita mesmo de quem tem o papel.
const ModuleRoute = ({ module, adminOnly = false, children }) => {
  const { canWrite, loading } = usePermissions();
  const { user } = useAuth();
  const location = useLocation();
  const Guard = adminOnly ? AdminRoute : AmbassadorOrAdminRoute;
  if (loading) return <div className="flex justify-center items-center h-screen">Carregando...</div>;
  if (!canWrite(module)) return <Navigate to="/" replace />;
  if (['urban_planning', 'arborization'].includes(module)) {
    if (!user?.is_admin && !user?.is_master) return <Navigate replace to={`${TERRITORIAL_BASE}/${module === 'arborization' ? 'arborizacao' : 'ruas'}${location.search}`} />;
    return children;
  }
  return <Guard>{children}</Guard>;
};

function AppShell() {
  const access = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { isNative, isInteractive } = useNativeUIMode();
  const isDesktopViewport = useIsDesktopViewport();
  const adoptionDesktop = isDesktopViewport && location.pathname === '/adoteumaarvore'
    && ['solicitar', 'minhas'].includes(new URLSearchParams(location.search).get('aba'));
  const patrolBlockedOnDesktop = isPatrolBlockedOnDesktop({
    isNative,
    isDesktop: isDesktopViewport,
  });

  // A patrulha é tela cheia: sem header, sem bottom nav e sem os paddings que
  // reservam o espaço deles. Sair pelo botão voltar do aparelho vem de graça,
  // por ser rota.
  //
  // `/patrulhar`, não `/patrulha/:id` — este segundo é a rota antiga da
  // patrulha compartilhada, hoje só um redirecionamento, e `/patrulha/buracos`
  // cairia nele como se "buracos" fosse um id.
  //
  // A Rota do Dia entra aqui SÓ na vista de mapa (`?vista=mapa`). A lista dela
  // continua sendo tela normal, com header e navegação — sair da lista no meio
  // é legítimo. O mapa é que precisa da tela inteira, e por isso o gatilho é a
  // query string, e não o caminho: as duas vistas são a mesma rota, para não
  // remontarem o percurso uma da outra (ver RotaDoDiaPage).
  const patrulhaAtiva =
    (location.pathname.startsWith('/patrulhar') && !patrolBlockedOnDesktop) ||
    location.pathname.startsWith('/conferir') ||
    (location.pathname === '/rota-do-dia' &&
      new URLSearchParams(location.search).get('vista') === 'mapa');
  const areaPrefeituraAtiva = location.pathname.startsWith('/prefeitura/');
  const interfaceIsolada = patrulhaAtiva || isolatedOperationalShell(user, location.pathname);
  const tomWorkspaceOpen = tomEnabled && location.pathname === TOM_PATH;

  // O painel municipal mantém seu layout e as permissões durante a navegação.
  // Seu boundary interno reinicia apenas o conteúdo da página que mudou.
  const boundaryKey = areaPrefeituraAtiva ? '/prefeitura' : isPipaDriverPath(location.pathname) ? '/operacao-pipa/pipeiro' : location.pathname;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (window.__tcNotifListenerInstalled) return;
    window.__tcNotifListenerInstalled = true;

    let listener = null;
    let disposed = false;
    const setup = async () => {
      try {
        const newListener = await LocalNotifications.addListener('localNotificationActionPerformed', async (notification) => {
          const filePath = notification.notification?.extra?.filePath;
          const contentType = notification.notification?.extra?.contentType;
          if (!filePath) return;
          try {
            await FileOpener.open({
              filePath,
              contentType: contentType || 'application/octet-stream',
            });
          } catch {
            void notifyNative({
              title: 'Não foi possível abrir o arquivo',
              body: 'O arquivo pode não estar mais acessível no dispositivo.',
              dedupeKey: `arquivo-indisponivel:${filePath}`,
            });
          }
        });

        if (disposed) {
          await newListener.remove();
          return;
        }
        listener = newListener;
      } catch {
        if (!disposed) window.__tcNotifListenerInstalled = false;
      }
    };
    void setup();

    return () => {
      disposed = true;
      window.__tcNotifListenerInstalled = false;
      try {
        listener?.remove();
      } catch {}
    };
  }, []);

  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    } catch {}
  }, [location.pathname]);

  // Safe area para browsers in-app (Instagram/Facebook)
  useEffect(() => {
    try {
      const ua = navigator.userAgent || '';
      const isInApp = /Instagram|FBAN|FBAV/i.test(ua);
      const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
      if (isInApp && isMobile) {
        const root = document.documentElement;
        // Ajustes conservadores para evitar sobreposição de barras
        root.style.setProperty('--safe-area-top', '8px', 'important');
        root.style.setProperty('--safe-area-bottom', '24px', 'important');
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (authLoading) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        try {
          if (Capacitor.isPluginAvailable('SplashScreen')) {
            SplashScreen.hide();
          }
        } catch {}
      });
    });
    return () => {
      try {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      } catch {}
    };
  }, [authLoading]);

  // ✅ Handler para Restauração de Estado (Android Activity Killed)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || interfaceIsolada || authLoading) return;

    const setupListener = async () => {
      // 0. Tentar recuperar manualmente via SharedPreferences (caso appRestoredResult falhe)
      try {
        const recovered = await VideoProcessor.recoverLostPhoto();
        if (recovered && (recovered.filePath || recovered.nativePath)) {
          const rawPath = recovered.filePath || recovered.nativePath;
          // Se câmera foi de outro contexto (ex: modal de atualização), não navega para /
          if (window.__NATIVE_CAMERA_CONTEXT__) {
            window.__NATIVE_CAMERA_PENDING_PHOTO__ = {
              rawPath,
              filename: `photo_restored_${Date.now()}.jpg`,
            };
            window.__NATIVE_CAMERA_CONTEXT__ = null;
          } else {
            window.__PENDING_RESTORED_PHOTO__ = recovered;
            void notifyNative({
              title: 'Foto recuperada',
              body: 'Sua foto foi restaurada após o reinício do aplicativo.',
              dedupeKey: `foto-recuperada:${rawPath}`,
            });
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('open-report-modal-with-photo'));
              if (window.location.pathname !== '/') {
                navigate('/', { replace: true });
              }
            }, 1000);
          }
        }
      } catch (e) {
//          console.warn('Erro ao verificar fotos perdidas:', e);
      }

      // 1. Listener padrão do Capacitor para restauração de plugin
      await CapacitorApp.addListener('appRestoredResult', (data) => {
//         console.log('🔄 App restaurado com resultado (Global):', data);
        
        // Verificar se é resultado de foto
        if ((data.pluginId === 'VideoProcessor' && data.methodName === 'capturePhoto') || 
            (data.pluginId === 'Camera' && (data.methodName === 'getPhoto' || data.methodName === 'pickImages'))) {
          
          if (data.success && data.data) {
            // Se a câmera foi aberta por useNativeCamera (ex: modal de atualização),
            // não navegar para / — o hook recuperará a foto via localStorage no remount.
            const nativeCameraCtx = (() => {
              try { return localStorage.getItem('__native_camera_context__'); } catch (_) { return null; }
            })();
            if (nativeCameraCtx === 'useNativeCamera') {
              try { localStorage.removeItem('__native_camera_context__'); } catch (_) {}
              const rawPath = data.data.filePath || data.data.path || data.data.webPath;
              if (rawPath) {
                try {
                  localStorage.setItem('__native_camera_pending_photo__', JSON.stringify({
                    rawPath, filename: `photo_restored_${Date.now()}.jpg`, ts: Date.now(),
                  }));
                } catch (_) {}
              }
              return; // não navega para /
            }

            // Fluxo padrão do ReportModal
            window.__PENDING_RESTORED_PHOTO__ = data.data;
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('open-report-modal-with-photo'));
              if (window.location.pathname !== '/') {
                navigate('/', { replace: true });
              }
            }, 1000);
          } else {
//              console.warn('⚠️ App restaurado mas sem dados de sucesso:', data);
             // Se falhou o plugin, tenta abrir o modal para verificar rascunho
             setTimeout(() => {
                window.dispatchEvent(new CustomEvent('open-report-modal-with-photo'));
             }, 1000);
          }
        }
      });

      // 2. Verificação de Segurança: Checar se existe rascunho salvo (caso appRestoredResult falhe)
      try {
        const { value } = await Preferences.get({ key: 'report_draft' });
        if (value) {
//             console.log('📦 Rascunho encontrado na inicialização! Tentando restaurar...');
            // Se encontrou rascunho, significa que o app morreu durante o form
            // Vamos forçar a abertura do modal
            setTimeout(() => {
                 window.dispatchEvent(new CustomEvent('open-report-modal-with-photo'));
            }, 1500); // Delay um pouco maior para garantir carga
        }
      } catch (e) {
        console.error('Erro ao verificar rascunho:', e);
      }
    };
    
    setupListener();
  }, [navigate, interfaceIsolada, authLoading]);

  // ✅ Handler para navegação via eventos customizados (sem recarregar)
  useEffect(() => {
    const handleNavigateTo = (event) => {
      try {
        // Verificar se navegação está bloqueada (durante processamento de foto/vídeo)
        if (window.__BLOCK_NAVIGATION__) {
//           console.log('Navegação bloqueada durante processamento de mídia');
          return;
        }
        
        const { url } = event.detail;
        if (url && window.location.pathname !== url) {
          // Usar React Router para navegar sem recarregar
          navigate(url, { replace: false });
        }
      } catch (error) {
        console.error('Erro ao navegar via evento:', error);
      }
    };

    window.addEventListener('navigate-to', handleNavigateTo);

    return () => {
      window.removeEventListener('navigate-to', handleNavigateTo);
    };
  }, [navigate]);

  // ✅ Guardas globais para evitar reload durante erros de mídia
  useEffect(() => {
    const handleGlobalError = (event) => {
      const msg = event.error?.message || event.error?.toString() || '';
      const isMediaRelated = msg.includes('Memory') || msg.includes('blob') || msg.includes('File');
      if (window.__BLOCK_MODAL_CLOSE__ || window.__BLOCK_NAVIGATION__ || isMediaRelated) {
        event.preventDefault?.();
        return false;
      }
      return undefined;
    };

    const handleGlobalRejection = (event) => {
      const msg = event.reason?.message || event.reason?.toString() || '';
      const isMediaRelated = msg.includes('Memory') || msg.includes('blob') || msg.includes('File');
      if (window.__BLOCK_MODAL_CLOSE__ || window.__BLOCK_NAVIGATION__ || isMediaRelated) {
        event.preventDefault?.();
        return false;
      }
      return undefined;
    };

    window.addEventListener('error', handleGlobalError, true);
    window.addEventListener('unhandledrejection', handleGlobalRejection);
    return () => {
      window.removeEventListener('error', handleGlobalError, true);
      window.removeEventListener('unhandledrejection', handleGlobalRejection);
    };
  }, []);

  const launchUrlProcessed = React.useRef(false);

  // ✅ Handler para Deep Links (App Links)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let urlListener = null;

    const handleDeepLink = (url) => {
      try {
        // Extrair o ID da bronca da URL
        // Formatos suportados:
        // - trombonecidadao://bronca/[ID]
        // - https://trombone-cidadao.vercel.app/bronca/[ID]
        // - https://trombonecidadao.com.br/bronca/[ID]
        
        let reportId = null;
        
        // Verificar se é um deep link customizado
        if (url.includes('trombonecidadao://bronca/')) {
          reportId = url.split('trombonecidadao://bronca/')[1]?.split('?')[0]?.split('#')[0];
        }
        // Verificar se é um link HTTPS
        else if (url.includes('/bronca/')) {
          reportId = url.split('/bronca/')[1]?.split('?')[0]?.split('#')[0];
        }
        
        if (reportId) {
          // Navegar para a página da bronca
          // Usar window.location.pathname para evitar dependência do hook location
          if (!window.location.pathname.includes(`/bronca/${reportId}`)) {
//             console.log(`🔗 Deep Link detectado: Navegando para bronca ${reportId}`);
            navigate(`/bronca/${reportId}`, { replace: true });
          }
        }
      } catch (error) {
        // Erro silencioso - deep link não funcionou
        console.error('Erro ao processar deep link:', error);
      }
    };

    const handleAppUrl = async () => {
      try {
        const { App } = await import('@capacitor/app');
        
        // Verificar URL quando o app abre (app foi aberto por um link)
        // Usar ref para garantir que só verificamos uma vez por sessão
        if (!launchUrlProcessed.current) {
          launchUrlProcessed.current = true;
          try {
            const appUrl = await App.getLaunchUrl();
            if (appUrl?.url) {
//               console.log('🚀 App iniciado via URL:', appUrl.url);
              // Delay pequeno para garantir que o router está pronto
              setTimeout(() => {
                handleDeepLink(appUrl.url);
              }, 500);
            }
          } catch (error) {
            // getLaunchUrl pode falhar se não houver URL, isso é normal
          }
        }

        // Listener para quando o app recebe uma URL enquanto está aberto
        urlListener = await App.addListener('appUrlOpen', (event) => {
//           console.log('🔗 App recebeu URL (appUrlOpen):', event.url);
          handleDeepLink(event.url);
        });
      } catch (error) {
        console.error('Erro ao configurar deep links:', error);
      }
    };

    handleAppUrl();

    return () => {
      if (urlListener) {
        Promise.resolve(urlListener).then(listener => listener && listener.remove && listener.remove());
      }
    };
  }, [navigate]); // Remover location.pathname para evitar loops

  const workRedirect = !authLoading && operationalRedirect(user, location.pathname);
  if (workRedirect) return <Navigate to={workRedirect} replace />;
  if (!authLoading && user && !user.is_admin && !user.is_master && !user.app_metadata?.pipa_driver && access.loading
    && ['/', '/feed', '/prefeitura/visao-geral'].includes(location.pathname)) return <div role="status" className="page-shell-fluid py-12">Abrindo painel…</div>;
  const territorialRedirect = !authLoading && !user?.app_metadata?.pipa_driver && !access.loading && !access.error && territorialEntryRedirect(user, access, location.pathname);
  if (territorialRedirect) return <Navigate to={territorialRedirect + location.search} replace />;
  if (!authLoading && shouldRedirectMunicipalityUser(user, location.pathname)) {
    return <Navigate to="/prefeitura/visao-geral" replace />;
  }

  // O retorno OAuth e as páginas públicas (feed/mapa) também passam pelo gate.
  // Visitantes continuam navegando; uma sessão com dados faltantes deve concluir
  // o cadastro mesmo ao abrir um link direto ou reiniciar o app nativo.
  if (shouldCompleteProfile({ user, loading: authLoading, pathname: location.pathname })) {
    return <Navigate to="/completar-cadastro" replace state={{ from: location }} />;
  }

  return (
    <UploadProvider>
      <SEO />
      <AudienceTracker />
      <MobileHeaderProvider>
        {/* bg-surface-base em vez do #F9FAFB fixo: o padding inferior do <main>
            (que reserva o espaco da bottom nav) deixava esse cinza claro
            aparecer como uma faixa no tema escuro ao chegar no fim da pagina. */}
        <div className={`min-h-screen bg-surface-base text-content-primary flex flex-col${adoptionDesktop ? ' tree-adoption-app' : ''}`}>
          {!interfaceIsolada && (!isNative || !isInteractive) && <Header />}
          {!interfaceIsolada && isNative && isInteractive && <MobileHeader />}
          {!isNative && !interfaceIsolada && <AppDownloadBanner suspended={tomWorkspaceOpen} />}
          <main
            className={`flex-grow flex flex-col min-h-0 ${interfaceIsolada ? '' : 'pb-20 lg:pb-0'}${adoptionDesktop ? ' tree-adoption-app-main' : ''}`}
            style={{
              paddingTop: interfaceIsolada
                ? 0
                : (isNative && isInteractive)
                  ? 'calc(var(--header-bar-height) + var(--header-safe-top))'
                  : 'calc(var(--header-bar-height) + var(--header-safe-top) + var(--app-banner-height, 0px) + var(--desktop-extra-top, 0px))',
              paddingBottom: interfaceIsolada || adoptionDesktop || tomWorkspaceOpen
                ? 0
                : (isNative && isInteractive)
                  ? 'calc(4.5rem + env(safe-area-inset-bottom, 0px))'
                  : 'calc(5rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="flex-1 min-h-0 flex flex-col">
              {!interfaceIsolada && <PendingInviteBanner />}
              {!interfaceIsolada && <AppFeedbackBanner />}
              {/* Fora do painel municipal, a key reinicia a tela de erro ao navegar. */}
              <ErrorBoundary key={boundaryKey} resetKey={location.pathname}>
              <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/operacao-pipa/login" element={<LoginPage accessContext="pipa" />} />
              <Route path="/prefeitura/login" element={<LoginPage accessContext="municipality" />} />
              <Route path="/operacao-pipa/recuperar-senha" element={<ForgotPasswordPage returnTo="/operacao-pipa/login" />} />
              <Route path="/prefeitura/recuperar-senha" element={<ForgotPasswordPage returnTo="/prefeitura/login" />} />
              <Route path="/cadastro" element={<RegisterPage />} />
              <Route path="/completar-cadastro" element={<CompleteProfilePage />} />
              <Route path="/seja-embaixador" element={<BecomeAmbassadorPage />} />
              <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
              <Route path="/termos-de-uso" element={<TermsOfUsePage />} />
              {/* Pública sem login: quem tem o token é quem recebeu o e-mail.
                  Exigir cadastro de servidor público para confirmar recebimento
                  de um ofício seria garantir que ninguém confirmasse. */}
              <Route path="/orgao/relatorio/:token" element={<OrgaoRelatorioPage />} />
              <Route path="/prefeitura/convite/:token" element={<MunicipalityInvitePage />} />
              <Route path="/prefeitura/convite/:token/cadastro" element={<MunicipalityRegisterPage />} />
              <Route path="/operacao-pipa/pipeiro/:view?" element={<PrivateRoute><PipaDriverPage /></PrivateRoute>} />
              <Route path="/operacao-pipa/pipeiro/senha" element={<PrivateRoute><ChangePasswordPage returnTo="/operacao-pipa/pipeiro" /></PrivateRoute>} />
              <Route element={<PrivateRoute><MunicipalityLayout /></PrivateRoute>}>
                <Route path="/prefeitura/operacao-pipa/:section?" element={<OperationPipaPage />} />
                <Route path="/prefeitura/gestao-territorial/:module?/:section?" element={<TerritorialPanelPage />} />
                <Route path="/prefeitura/adote-uma-arvore" element={<TreeAdoptionManagementPage />} />
                <Route path="/prefeitura/adote-uma-arvore/solicitacoes" element={<TreeAdoptionManagementPage />} />
                <Route path="/prefeitura/adote-uma-arvore/viveiros" element={<TreeAdoptionManagementPage section="nurseries" />} />
                <Route path="/prefeitura/adote-uma-arvore/comunidade" element={<TreeAdoptionManagementPage section="community" />} />
                <Route path="/prefeitura/executor" element={<ExecutorPanelPage />} />
                <Route path="/prefeitura/executor/:activity" element={<ExecutorPanelPage />} />
                <Route path="/prefeitura/executor/:activity/ordem/:id" element={<ExecutorOrderPage />} />
                <Route path="/prefeitura/executor/:activity/estatisticas" element={<ExecutorStatsPage />} />
                <Route path="/prefeitura/executor/:activity/perfil" element={<ElectricianProfilePage />} />
                <Route path="/prefeitura/eletricista" element={<ElectricianPanelPage />} />
                <Route path="/prefeitura/eletricista/hoje" element={<Navigate to="/prefeitura/eletricista" replace />} />
                <Route path="/prefeitura/eletricista/estatisticas" element={<ElectricianStatsPage />} />
                <Route path="/prefeitura/eletricista/estatisticas/geral" element={<MunicipalLightingStatsPage />} />
                <Route path="/prefeitura/eletricista/ordem/:id" element={<ElectricianOrderPage />} />
                <Route path="/prefeitura/eletricista/perfil" element={<ElectricianProfilePage />} />
                <Route path="/prefeitura/eletricista/patrulha" element={<ElectricianPatrolPage />} />
                <Route path="/prefeitura/eletricista/patrulha/ativa" element={<ElectricianPatrolPage running />} />
                <Route path="/prefeitura/eletricista/patrulhas" element={<MyPatrolsPage electrician />} />
                <Route path="/prefeitura/visao-geral" element={<MunicipalOverviewPage />} />
                <Route path="/prefeitura/demandas" element={<MunicipalDemandsPage />} />
                <Route path="/prefeitura/demandas/nova" element={<MunicipalDemandsPage view="form" />} />
                <Route path="/prefeitura/demandas/:id" element={<MunicipalDemandsPage view="form" />} />
                <Route path="/prefeitura/broncas" element={<MunicipalReportsPage />} />
                <Route path="/prefeitura/mapa" element={<MunicipalReportsPage view="map" />} />
                <Route path="/prefeitura/broncas/:reportId" element={<MunicipalReportsPage />} />
                <Route path="/prefeitura/iluminacao" element={<MunicipalLightingPage />} />
                <Route path="/prefeitura/iluminacao/estatisticas" element={<MunicipalLightingStatsPage />} />
                <Route path="/prefeitura/configuracoes" element={<MunicipalServiceSettingsPage />} />
                <Route path="/prefeitura/secretarias" element={<ManageAgencyChannelsPage />} />
                <Route path="/prefeitura/equipe" element={<MunicipalityTeamPage />} />
              </Route>
              <Route path="/prefeitura/acesso" element={<PrivateRoute><MunicipalityAccessPage /></PrivateRoute>} />
              <Route path="/app" element={<AppLandingPage />} />
              <Route path="/convite/:token" element={<AcceptInvitePage />} />
              
              {tomEnabled && <Route path={TOM_PATH} element={<TomPage />} />}
              <Route path="/" element={<HomeRouter />} />
              <Route path="/feed" element={<FeedPage />} />
              <Route path="/mapa" element={<MapPage />} />
              {/* Mesma MapPage: o modo navegação é um overlay sobre o mapa, e
                  renderizar o mesmo componente evita desmontar o Leaflet ao
                  entrar. O botão voltar do aparelho sai do modo. */}
              <Route path="/missoes" element={<MissionsPage />} />
              {/* Histórico é dado pessoal: exige sessão, como o painel. */}
              <Route path="/minhas-patrulhas" element={<PrivateRoute><MyPatrolsPage /></PrivateRoute>} />
              {/* Sem categoria, `/patrulhar` era PatrolRunPage e redirecionava
                  de volta para a central. Agora e a tela de escolha — o destino
                  natural de todo botao de patrulha. */}
              <Route
                path="/patrulhar"
                element={patrolBlockedOnDesktop ? <PatrolDesktopUnavailablePage /> : <PatrolPickPage />}
              />
              <Route
                path="/patrulhar/:categoria"
                element={patrolBlockedOnDesktop ? <PatrolDesktopUnavailablePage /> : <PatrolRunPage />}
              />
              {/* Conferir os pontos marcados. Tela cheia como a patrulha, e
                  privada: responder um ponto é ação de conta. */}
              <Route path="/conferir" element={<PrivateRoute><AuditRunPage /></PrivateRoute>} />
              {/* A Rota do Dia NÃO é tela cheia de patrulha: é um percurso a pé
                  que a pessoa lê e executa olhando a rua, não o aparelho. Fica
                  fora de `patrulhaAtiva` de propósito — o header e a navegação
                  continuam ali, porque sair dela no meio é legítimo.
                  Privada: cada parada responde em nome da conta. */}
              <Route path="/rota-do-dia" element={<PrivateRoute><RotaDoDiaPage /></PrivateRoute>} />
              {/* Coleção da cidade (fase 5). Pública para ler; registrar visita
                  exige conta, porque a coleção é pessoal. */}
              <Route path="/colecao" element={<ColecaoPage />} />
              {/* Consentimento e confirmação do sensoriamento passivo. A tela
                  existe antes de a função ser liberada de propósito: o texto do
                  consentimento é o artefato que precisa de revisão jurídica. */}
              <Route path="/sensoriamento" element={<PrivateRoute><SensoriamentoPage /></PrivateRoute>} />
              {/* Rota antiga da patrulha: links e atalhos salvos continuam
                  funcionando, agora caindo no hub em vez de numa tela morta. */}
              <Route path="/mapa/patrulha" element={<Navigate to="/missoes" replace />} />
              {/* A tela da patrulha de alguém deixou de existir (ago/2026).

                  Ela mostrava três números e um convite — a mesma cara para uma
                  volta no bairro inteiro e para vinte segundos abertos por
                  engano. Quem chegava pelo story não encontrava razão para
                  ficar, e quem era dono já via tudo no próprio histórico.

                  A ROTA FICA. O sticker do story aponta para
                  `/share/patrulha/:id`, que a share-preview responde com a
                  prévia rica e depois redireciona o navegador para cá. Apagar a
                  rota faria todo story já publicado terminar numa tela em
                  branco. Ela vira porta de entrada: a prévia continua contando
                  o que a pessoa fez, e o toque leva ao app. */}
              <Route path="/patrulha/:id" element={<Navigate to="/" replace />} />
              <Route path="/home-legado" element={<HomePageImproved />} />
              <Route path="/buscar" element={<SearchPage />} />
              {/* UMA TELA DE BRONCAS, E NÃO DUAS
                  `/broncas` era o feed completo e `/mapa` era o mapa — mesmo
                  conteúdo, mesmos filtros, dois layouts, e a dúvida permanente
                  de qual das duas era a de verdade. O mapa ganhou o modo LISTA
                  (como pavimentação e obras já tinham), então a segunda tela
                  deixou de ter função própria.
                  A query string vai junto: é ela que carrega `?criar_bronca=1`
                  do retorno do login e `?rua=` do atalho de Minha Rua.
                  A tela antiga fica em `/broncas-legado`, pelo mesmo motivo
                  que a home anterior ficou em `/home-legado`: trocar uma tela
                  central é o tipo de mudança que se quer poder desfazer. */}
              <Route path="/broncas" element={<ParaOMapaDeBroncas />} />
              <Route path="/broncas-legado" element={<HomePage />} />
              <Route path="/bronca/:reportId" element={<ReportPage />} />
              <Route path="/acompanhar-bronca/:reportId" element={<AnonymousReportTrackingPage />} />
            <Route path="/abaixo-assinados" element={<PetitionsOverviewPage />} />
            <Route path="/abaixo-assinado/:id" element={<PetitionPage />} />
            <Route path="/abaixo-assinado-moderno/:id" element={<PetitionPageModern />} />
              <Route path="/sobre" element={<AboutPage />} />
              <Route path="/estatisticas" element={<StatsPage />} />
              <Route path="/obras-publicas" element={<PublicWorksPage />} />
              <Route path="/obras-publicas/:workId" element={<WorkDetailsPageProject />} />
              <Route path="/imoveis-alugados" element={<RentalPropertiesPage />} />
              <Route path="/imoveis-alugados/:id" element={<RentalPropertyDetailsPage />} />
              <Route path="/agora" element={<AgoraPage />} />
              <Route path="/agora/:eventId" element={<CityEventPage />} />
              <Route path="/share/radar/:eventId" element={<CityEventPage />} />
              <Route path="/share/perfil/:username" element={<PublicProfilePage />} />
              {/* Fallback para hospedagens que entreguem o SPA antes de aplicar
                  o proxy social. O .htaccess/Vercel normalmente envia esta URL
                  para share-street; se isso nao acontecer, o visitante ainda
                  abre a rua em vez de cair no 404. */}
              <Route path="/share/rua/:streetId" element={<PavementStreetPage />} />
              <Route path="/mapa-pavimentacao/rua/:streetId" element={<PavementStreetPage />} />
              <Route path="/mapa-pavimentacao" element={<PavementMapPage />} />
              <Route path="/mapa-arborizacao" element={<ArborizationMapPage />} />
              <Route path="/adoteumaarvore" element={<AdoptTreePage />} />
              <Route path="/adote-uma-arvore" element={<Navigate replace to={{ pathname: "/adoteumaarvore", search: location.search, hash: location.hash }} />} />
              <Route path="/arvores-da-comunidade" element={<CommunityTreesPage />} />
              <Route path="/arvores-da-comunidade/nova" element={<CommunityTreeRegistrationPage />} />
              <Route path="/arvores-da-comunidade/:id/editar" element={<CommunityTreeRegistrationPage />} />
              <Route path="/arvores-da-comunidade/:id" element={<CommunityTreeProfilePage />} />
              <Route path="/arborizacao/arvore/:id" element={<TreePage />} />
              <Route path="/arborizacao/gerenciar" element={<ModuleRoute module="arborization"><ArborizationMapPage management /></ModuleRoute>} />
              <Route path="/admin/arborizacao" element={<ModuleRoute module="arborization"><ArborizationMapPage management /></ModuleRoute>} />
              <Route path="/admin/arborizacao/solicitacoes" element={<ModuleRoute module="arborization" adminOnly><TreeAdoptionManagementPage admin /></ModuleRoute>} />
              <Route path="/vereadores/:cityId/:slug" element={<CouncilorProfilePage />} />
              <Route path="/camara" element={<LegislativeEntry />} />
              <Route path="/camara/:cityId" element={<LegislativePage />} />
              <Route path="/camara/:cityId/vereadores" element={<LegislativePage view="directory" />} />
              <Route path="/camara/:cityId/vereadores/:parliamentarianId" element={<LegislativePage view="parliamentarian" />} />
              <Route path="/camara/:cityId/materias" element={<LegislativePage view="matters" />} />
              <Route path="/camara/:cityId/materias/:matterId" element={<LegislativePage view="matter" />} />
              <Route path="/camara/:cityId/sessoes" element={<LegislativePage view="sessions" />} />
              <Route path="/camara/:cityId/sessoes/:sessionId" element={<LegislativePage view="session" />} />
              <Route path="/camara/:cityId/demandas" element={<LegislativePage view="recurrences" />} />
              <Route path="/share/vereador/:cityId/:slug" element={<CouncilorProfilePage />} />
              <Route path="/guia-da-cidade" element={<ServicesPage />} />
              <Route path="/guia-da-cidade/categoria/:categoryId" element={<ServicesPage />} />
              <Route path="/guia-da-cidade/transporte/:id" element={<TransportDetailsPage />} />
              <Route path="/guia-da-cidade/ponto-turistico/:id" element={<TouristSpotDetailsPage />} />
              <Route path="/guia-da-cidade/guia/:id" element={<DirectoryDetailsPage />} />
              <Route path="/share/guia/:id" element={<DirectoryDetailsPage />} />
              <Route path="/share/guia/categoria/:categoryId" element={<ServicesPage />} />
              <Route path="/share/guia" element={<ServicesPage />} />
              <Route path="/guiadacidade/*" element={<LegacyGuideRedirect />} />
              <Route path="/servicos/*" element={<LegacyGuideRedirect />} />
              <Route path="/noticias" element={<NewsPage />} />
              <Route path="/noticias/:newsId" element={<NewsDetailsPage />} />
              <Route path="/contato" element={<ContactPage />} />
  
              {/* Rotas legadas do perfil público; a canônica curta fica antes do fallback. */}
              <Route path="/u/:username" element={<PublicProfilePage />} />
              <Route path="/@:username" element={<PublicProfilePage />} />

              <Route path="/perfil" element={<PrivateRoute><ProfilePage /></PrivateRoute>} />
              <Route path="/configuracoes" element={<PrivateRoute><ProfileSettingsPage /></PrivateRoute>} />
              <Route path="/explorar" element={<ExplorePage />} />
              <Route path="/seguindo" element={<FollowingActivityPage />} />
              <Route path="/perfil/pagina-legislativa/:councilorId" element={<PrivateRoute><ManageMyCouncilorPage /></PrivateRoute>} />
              <Route path="/perfil/preferencias" element={<PrivateRoute><NativePreferencesPage /></PrivateRoute>} />
              <Route path="/minhas-peticoes" element={<PrivateRoute><MyPetitionsPage /></PrivateRoute>} />
              <Route path="/favoritos" element={<Navigate to="/seguindo?aba=broncas" replace />} />
              <Route path="/salvos-outros" element={<PrivateRoute><FavoritesPage /></PrivateRoute>} />
              <Route path="/obras-favoritas" element={<PrivateRoute><FavoriteWorksPage /></PrivateRoute>} />
              <Route path="/painel-usuario" element={<PrivateRoute><LegacyUserDashboardRedirect /></PrivateRoute>} />
              <Route path="/alterar-senha" element={<PrivateRoute><ChangePasswordPage /></PrivateRoute>} />
              <Route path="/excluir-conta" element={<PrivateRoute><DeleteAccountPage /></PrivateRoute>} />
              
              <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
              <Route path="/admin/audiencia" element={<AdminRoute><AudienceAnalyticsPage /></AdminRoute>} />
              <Route path="/admin/moderacao/:type" element={<ModuleRoute module="moderation" adminOnly><ModerationPage /></ModuleRoute>} />
              {/* Fila de auditoria de CADASTRO (ponto, categoria, risco). Tela
                  separada da moderação de conteúdo de propósito: aqui não se
                  aprova nada, corrige-se o registro — e juntar as duas faria a
                  segunda ser despachada com o hábito da primeira. */}
              <Route path="/admin/auditorias" element={<ModuleRoute module="moderation" adminOnly><AuditRequestsPage /></ModuleRoute>} />
              {/* Metas comunitárias e mutirões (fase 3). Gestão é de quem
                  responde pela cidade; a página da meta é pública, porque o
                  relatório público só serve se for público. */}
              <Route path="/admin/metas" element={<AdminRoute><ManageCommunityGoalsPage /></AdminRoute>} />
              {/* Campanhas sazonais editoriais (fase 4). Sem agendador de
                  propósito: escrever a chamada é o trabalho, e nenhuma regra a
                  gera. */}
              <Route path="/admin/campanhas" element={<AdminRoute><ManageCampaignsPage /></AdminRoute>} />
              {/* Avaliação do assistente de categoria (fase 5). Sem botão de
                  ligar: a habilitação é consequência da medição. */}
              <Route path="/admin/assistente" element={<AdminRoute><AssistEvaluationPage /></AdminRoute>} />
              <Route path="/meta/:id" element={<MetaComunitariaPage />} />
              <Route path="/admin/usuarios" element={<AdminRoute><ManageUsersPage /></AdminRoute>} />
              <Route path="/admin/permissoes" element={<MasterRoute><ManagePermissionsPage /></MasterRoute>} />
              <Route path="/admin/prefeituras" element={<AdminRoute><ManageMunicipalitiesPage /></AdminRoute>} />
              <Route path="/admin/canais-do-orgao" element={<Navigate to="/admin/prefeituras" replace />} />
              <Route path="/admin/servicos" element={<ModuleRoute module="services" adminOnly><ManageServicesPage /></ModuleRoute>} />
              <Route path="/servicos/gerenciar" element={<ModuleRoute module="services"><ManageServicesPage /></ModuleRoute>} />
              <Route path="/admin/noticias" element={<AdminRoute><ManageNewsPage /></AdminRoute>} />
              <Route path="/admin/editorial" element={<AdminRoute><EditorialPage /></AdminRoute>} />
              <Route path="/admin/obras" element={<ModuleRoute module="works" adminOnly><ManageWorksPage /></ModuleRoute>} />
              <Route path="/obras/gerenciar" element={<ModuleRoute module="works"><ManageWorksPage /></ModuleRoute>} />
              <Route path="/admin/imoveis-alugados" element={<ModuleRoute module="rentals" adminOnly><ManageRentalPropertiesPage /></ModuleRoute>} />
              <Route path="/imoveis-alugados/gerenciar" element={<ModuleRoute module="rentals"><ManageRentalPropertiesPage /></ModuleRoute>} />
              <Route path="/admin/obras/opcoes" element={<ModuleRoute module="works" adminOnly><ManageWorkOptionsPage /></ModuleRoute>} />
              <Route path="/admin/pavimentacao" element={<ModuleRoute module="urban_planning"><ManagePavementPage /></ModuleRoute>} />
              <Route path="/admin/vereadores" element={<ModuleRoute module="pavement" adminOnly><ManageCouncilorsPage /></ModuleRoute>} />
              <Route path="/admin/legislativo" element={<ModuleRoute module="legislative" adminOnly><ManageLegislativePage /></ModuleRoute>} />
              <Route path="/pavimentacao/gerenciar" element={<ModuleRoute module="urban_planning"><ManagePavementPage /></ModuleRoute>} />
              <Route path="/admin/configuracoes" element={<AdminRoute><SiteSettingsPage /></AdminRoute>} />
              <Route path="/admin/identidade-da-cidade" element={<AdminRoute><ManageCityIdentityPage /></AdminRoute>} />
              <Route path="/admin/categorias" element={<AdminRoute><ManageCategoriesPage /></AdminRoute>} />
              <Route path="/admin/reports" element={<ModuleRoute module="moderation" adminOnly><ManageReportsPage /></ModuleRoute>} />
              <Route path="/admin/broncas" element={<ModuleRoute module="moderation" adminOnly><ManageReportsPage /></ModuleRoute>} />
              <Route path="/admin/petitions" element={<AdminRoute><ManagePetitionsPage /></AdminRoute>} />
              <Route path="/admin/assinaturas" element={<AdminRoute><ManagePetitionsPage /></AdminRoute>} />
              <Route path="/admin/signatures" element={<Navigate to="/admin/petitions" replace />} />
              <Route path="/admin/trash" element={<AdminRoute><TrashPage /></AdminRoute>} />
              <Route path="/admin/lixeira" element={<AdminRoute><TrashPage /></AdminRoute>} />
              <Route path="/admin/embaixadores" element={<AdminRoute><ManageMastersPage /></AdminRoute>} />
              <Route path="/admin/embaixador/:id" element={<AdminRoute><AmbassadorProfilePage /></AdminRoute>} />
              <Route path="/embaixador" element={<PrivateRoute><AmbassadorPage /></PrivateRoute>} />
              <Route path="/settings/notifications" element={<NotificationPreferences />} />
              {/* Deve permanecer depois das rotas de uma parte e antes do 404.
                  Nomes de rotas são bloqueados pela validação de username. */}
              <Route path="/:username" element={<PublicProfilePage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
              </ErrorBoundary>
            </div>
          </main>
          {!interfaceIsolada && !adoptionDesktop && !tomWorkspaceOpen && (!isNative || !isInteractive) && <Footer />}
          {/* O modo navegação ocupa a tela inteira: a barra roubaria 64px da
              via à frente e oferece destinos que ninguém deve tocar dirigindo.
              Sair é pelo X do painel ou pelo botão voltar do aparelho. */}
          {!interfaceIsolada && <TomFloatingLink />}
          {!interfaceIsolada && <BottomNav />}
          <ReportSubmissionNotice showConfirmation={!areaPrefeituraAtiva} />
          <ReportMediaManager />
        </div>
      </MobileHeaderProvider>
    </UploadProvider>
  );
}

export default function App() {
  return (
    <NativeUIModeProvider>
      <IosAppUpdateNotice />
      <MunicipalAccountGate><PermissionsProvider><AppShell /></PermissionsProvider></MunicipalAccountGate>
    </NativeUIModeProvider>
  );
}

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Capacitor } from '@capacitor/core';
import { getStoreUrl, detectPlatform } from '@/config/storeLinks';

const AppDownloadBanner = ({ suspended = false }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const visible = isVisible && !suspended;

  // Notificar o App.jsx quando o banner estiver visível para ajustar padding
  useEffect(() => {
    if (visible) {
      // Calcular altura dinâmica baseada no tamanho da tela
      const isMobile = window.innerWidth < 640;
      const height = isMobile ? '3rem' : '3.5rem';
      document.documentElement.style.setProperty('--app-banner-height', height);
    } else {
      document.documentElement.style.setProperty('--app-banner-height', '0px');
    }
  }, [visible]);

  useEffect(() => {
    // Verificar se o banner foi fechado anteriormente
    const dismissed = localStorage.getItem('app-download-banner-dismissed');
    if (dismissed) {
      setIsDismissed(true);
      return;
    }

    // Verificar se já está no app nativo (Capacitor)
    const isNative = Capacitor.isNativePlatform();
    if (isNative) {
      setIsDismissed(true);
      return;
    }

    // Mostrar apenas em mobile (não desktop)
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (isMobile) {
      // Pequeno delay para animação suave
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem('app-download-banner-dismissed', 'true');
    setIsDismissed(true);
  };

  const handleDownload = () => {
    // Escolhe a loja conforme o dispositivo (iOS → App Store quando configurada).
    const { isIOS } = detectPlatform();
    const storeUrl = getStoreUrl({ isIOS });
    window.open(storeUrl, '_blank');
  };

  if (isDismissed || !visible) {
    return null;
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: -100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -100, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed top-0 left-0 right-0 z-[1000] bg-gradient-to-r from-primary to-primary/90 text-white shadow-lg"
          style={{ 
            paddingTop: 'calc(var(--safe-area-top))',
            top: 'calc(var(--header-bar-height) + var(--safe-area-top))'
          }}
        >
          <div className="container mx-auto px-3 sm:px-4 py-2 sm:py-3">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                <div className="flex-shrink-0">
                  <img 
                    src="/logo.png" 
                    alt="Trombone Cidadão" 
                    className="w-8 h-8 sm:w-10 sm:h-10 object-contain"
                    onError={(e) => {
                      // Fallback para ícone se logo não carregar
                      e.target.style.display = 'none';
                      const parent = e.target.parentElement;
                      if (parent && !parent.querySelector('.fallback-icon')) {
                        const icon = document.createElement('div');
                        icon.className = 'fallback-icon';
                        icon.innerHTML = '<svg class="w-8 h-8 sm:w-10 sm:h-10" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L2 7v10c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-10-5z"/></svg>';
                        parent.appendChild(icon);
                      }
                    }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-semibold leading-tight">
                    Baixe o app Trombone Cidadão
                  </p>
                  <p className="text-xs text-white/80 leading-tight hidden sm:block">
                    Tenha acesso rápido e notificações
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <Button
                  onClick={handleDownload}
                  size="sm"
                  className="bg-surface-raised text-primary hover:bg-white/90 text-xs sm:text-sm font-semibold gap-1 sm:gap-2 px-2 sm:px-4 h-8 sm:h-9"
                >
                  <Download className="w-3 h-3 sm:w-4 sm:h-4" />
                  <span className="hidden sm:inline">Baixar</span>
                  <span className="sm:hidden">App</span>
                </Button>
                <button
                  onClick={handleDismiss}
                  className="p-1 hover:bg-white/20 rounded-full transition-colors flex-shrink-0"
                  aria-label="Fechar banner"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AppDownloadBanner;


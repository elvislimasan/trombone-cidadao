import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';

export default function AnonymousReportCaptcha({ widgetRef, onChange }) {
  const container = useRef(null);
  const [size, setSize] = useState(null);
  const [message, setMessage] = useState('Carregando verificação…');
  const unavailable = 'Não foi possível carregar a verificação. Você pode entrar para enviar a bronca.';

  useLayoutEffect(() => {
    const element = container.current;
    const measure = () => {
      const width = element.clientWidth;
      if (width > 0) setSize(width < 304 ? 'compact' : 'normal');
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    onChange(null);
  }, [onChange, size]);

  return (
    <div className="space-y-2 pb-3" role="group" aria-label="Verificação para envio anônimo">
      <div ref={container} className="flex justify-center">
        {size && (
          <ReCAPTCHA
            key={size}
            ref={widgetRef}
            sitekey={import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI'}
            size={size}
            hl="pt-BR"
            asyncScriptOnLoad={({ errored }) => setMessage(errored ? unavailable : '')}
            onChange={(token) => {
              onChange(token);
              setMessage('');
            }}
            onExpired={() => {
              onChange(null);
              setMessage('A verificação expirou. Confirme novamente.');
            }}
            onErrored={() => {
              onChange(null);
              setMessage(unavailable);
            }}
          />
        )}
      </div>
      {message && <p className="text-xs text-muted-foreground" role="status">{message}</p>}
    </div>
  );
}

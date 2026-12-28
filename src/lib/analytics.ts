// Tracking de eventos hacia GA4 y Meta Pixel. No-op si no están cargados.

type EventParams = Record<string, string | number | undefined>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

export function trackEvent(name: string, params?: EventParams) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', name, params);
  window.fbq?.('trackCustom', name, params);
}

// Eventos estándar del funnel — nombres compatibles con GA4 ecommerce y
// eventos estándar de Meta (mejor optimización de pauta que eventos custom).
export function trackGeneratorStep(step: number, state?: string) {
  trackEvent('generator_step', { step, state });
}

export function trackBeginCheckout(state: string, plan: string) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', 'begin_checkout', {
    currency: 'MXN', value: 499, items: [{ item_name: plan, item_category: state }],
  });
  window.fbq?.('track', 'InitiateCheckout', { currency: 'MXN', value: 499 });
}

// La medición se carga después de limpiar la URL de /success: si aún no está lista se espera un
// momento, para no perder la conversión. Con bloqueador nunca llega y se deja de intentar.
export function trackPurchase(folio: string, waitMs = 8000) {
  if (typeof window === 'undefined') return;
  if (!window.gtag && !window.fbq && waitMs > 0) {
    setTimeout(() => trackPurchase(folio, waitMs - 250), 250);
    return;
  }
  window.gtag?.('event', 'purchase', {
    transaction_id: folio, currency: 'MXN', value: 499,
  });
  // event_id = folio: el webhook manda el mismo Purchase por servidor y Meta deduplica.
  // content_name distingue las compras de contratos en el Pixel compartido con la póliza.
  window.fbq?.(
    'track',
    'Purchase',
    { currency: 'MXN', value: 499, content_name: 'Contrato de arrendamiento', content_type: 'product' },
    { eventID: folio },
  );
}

// Clic en una oferta de la pantalla de éxito (hoy: póliza jurídica en NL). Da la línea
// base de cuánta gente que compra el contrato se interesa por el siguiente producto.
export function trackUpsellClick(destino: string, folio: string) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', 'select_promotion', { promotion_name: destino, transaction_id: folio });
  window.fbq?.('trackCustom', 'ClickUpsell', { destino, content_name: 'Contrato de arrendamiento' });
}

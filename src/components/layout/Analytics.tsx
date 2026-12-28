"use client";

import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
// Etiqueta de Google Ads (cuenta Renters, renters.mkt@gmail.com). Es público, como el ID de GA4; se carga junto con
// gtag.js de GA4 (una sola descarga del script) y solo si GA4 está configurado, así dev/preview no ensucian los datos.
const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID ?? "AW-18552626970";

// GA4 + Meta Pixel. Solo se cargan si sus IDs están configurados en env,
// así dev/preview no ensucian los datos de producción.
export function Analytics() {
  const pathname = usePathname();
  const params = useSearchParams();
  // /imprimir lleva el token del contrato en la URL (y /api/pdf la abre con
  // Chromium): GA4 y el Pixel registrarían esa URL y se la enviarían a terceros.
  if (pathname?.startsWith("/imprimir")) return null;
  // Tras pagar, la URL trae la sesión de Stripe, que abre el contrato. /success la quita enseguida
  // y entonces sí se carga la medición.
  if (params.has("session_id") || params.has("token")) return null;
  // El panel de administración es interno: sin esto, tus propias visitas al admin cuentan como tráfico en GA4 y Meta.
  if (pathname?.startsWith("/admin")) return null;
  return (
    <>
      {GA_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_ID}');
              gtag('config', '${GOOGLE_ADS_ID}');
            `}
          </Script>
        </>
      )}

      {META_PIXEL_ID && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${META_PIXEL_ID}');
            fbq('track', 'PageView');
          `}
        </Script>
      )}
    </>
  );
}

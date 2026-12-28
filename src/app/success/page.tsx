"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, CheckCircle2, Download, Loader2 } from "lucide-react";
import { trackPurchase, trackUpsellClick } from "@/lib/analytics";
import { CORRECCION_GRATIS_HORAS } from "@/lib/compra";
import type { ContractState } from "@/lib/contract";
import { useContractStore } from "@/store/useContractStore";

type Result = { folio: string; pdf_token: string };
type View =
  | { kind: "loading" }
  | { kind: "slow" }
  | { kind: "error"; message: string; expired?: boolean }
  | { kind: "ready"; result: Result };

const MAX_ATTEMPTS = 30; // ~1 minuto a 2 s por intento
const SESSION_KEY = "renters-pago";

const read = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {}
};

const primary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-brand-primary px-6 font-semibold text-white transition-colors hover:bg-brand-primary-hover";

function Shell({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-xl flex-1 px-5 py-12 sm:py-20">{children}</main>;
}

function SuccessContent() {
  const router = useRouter();
  const params = useSearchParams();
  const fromUrl = params.get("session_id");
  const [view, setView] = useState<View>({ kind: "loading" });
  // El contrato recién pagado, para poder partir de él antes de limpiar el borrador.
  const [paid, setPaid] = useState<ContractState | null>(null);

  // La sesión de pago abre el contrato: sale de la URL antes de que carguen GA4 y el Pixel, que
  // la mandaban a terceros, y para que no quede en el historial ni en capturas.
  useEffect(() => {
    if (!fromUrl) return;
    write(SESSION_KEY, fromUrl);
    window.history.replaceState(null, "", "/success");
  }, [fromUrl]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;

    const verify = async (sessionId: string, attempt: number) => {
      const retry = () => {
        if (attempt >= MAX_ATTEMPTS) return setView({ kind: "slow" });
        timer = setTimeout(() => verify(sessionId, attempt + 1), 2000);
      };
      let res: Response;
      try {
        res = await fetch("/api/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sessionId }),
        });
      } catch {
        if (active) retry(); // sin conexión: el pago ya está hecho, no asustar
        return;
      }
      if (!active) return;
      // 402: el webhook aún no confirma. 5xx: falla pasajera.
      if (res.status === 402 || res.status >= 500) return retry();
      const data = await res.json().catch(() => ({}));
      if (!active) return;
      if (!res.ok) return setView({ kind: "error", message: data.error || "No pudimos verificar tu pago.", expired: data.expired });

      setView({ kind: "ready", result: data });
      // Recargar esta página no cuenta como otra venta ni borra un contrato nuevo ya empezado.
      if (read(`${SESSION_KEY}-${data.folio}`)) return;
      write(`${SESSION_KEY}-${data.folio}`, "1");
      trackPurchase(data.folio);
      const { contract, resetContract } = useContractStore.getState();
      if (contract.landlord.name) setPaid(contract);
      resetContract();
    };

    const sessionId = new URLSearchParams(window.location.search).get("session_id") ?? read(SESSION_KEY);
    timer = setTimeout(() => {
      if (sessionId) verify(sessionId, 0);
      else setView({ kind: "error", message: "No encontramos la sesión de pago.", expired: true });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  if (view.kind === "loading") {
    return (
      <Shell>
        <p role="status" className="flex items-center gap-3 text-lg">
          <Loader2 className="h-6 w-6 animate-spin text-brand-primary" aria-hidden /> Verificando tu pago…
        </p>
      </Shell>
    );
  }
  if (view.kind === "slow") {
    return (
      <Shell>
        <h1 className="text-2xl font-bold">Tu pago se está procesando</h1>
        <p className="mb-6 mt-3 text-text-muted">
          Está tardando más de lo normal. En cuanto se confirme, el contrato te llega por correo. No vuelvas a pagar: si en unos minutos no llega, escríbenos.
        </p>
        <Link href="/contacto" className={primary}>Escribir a soporte</Link>
      </Shell>
    );
  }
  if (view.kind === "error") {
    return (
      <Shell>
        <h1 className="text-2xl font-bold">No pudimos abrir tu contrato</h1>
        <p className="mb-6 mt-3 text-text-muted">{view.message}</p>
        <div className="flex flex-wrap gap-4">
          <Link href={view.expired ? "/reenviar-enlace" : "/contacto"} className={primary}>
            {view.expired ? "Pedir mi enlace" : "Escribir a soporte"}
          </Link>
        </div>
      </Shell>
    );
  }

  const { folio, pdf_token } = view.result;
  return (
    <Shell>
      <CheckCircle2 className="h-10 w-10 text-brand-accent" aria-hidden />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Tu contrato está listo</h1>
      <p className="mt-3 text-text-muted">
        Recibimos tu pago. También te enviamos el contrato por correo. Folio <span className="font-mono text-text-main">{folio}</span>
      </p>
      <a href={`/api/pdf?token=${pdf_token}`} target="_blank" rel="noopener" className={`${primary} mt-8 w-full sm:w-auto`}>
        <Download className="h-5 w-5" aria-hidden /> Descargar PDF
      </a>

      <div className="mt-12 divide-y divide-border-layout border-y border-border-layout">
        <section className="py-5">
          <h2 className="font-semibold">Antes de firmar</h2>
          <p className="mt-1 text-sm text-text-muted">
            Revisa nombres, montos y fechas. Si algo está mal, lo corregimos sin costo durante las primeras {CORRECCION_GRATIS_HORAS} horas.{" "}
            <Link href="/contacto" className="font-semibold text-brand-primary underline underline-offset-2">Pedir una corrección</Link>
          </p>
        </section>
        {paid && (
          <section className="py-5">
            <h2 className="font-semibold">¿Necesitas otro contrato para esta propiedad?</h2>
            <p className="mt-1 text-sm text-text-muted">Conservamos la propiedad, el arrendador y las condiciones. Solo capturas al nuevo inquilino y la fecha.</p>
            <button
              type="button"
              className="mt-2 min-h-11 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover"
              onClick={() => {
                useContractStore.getState().duplicateContract(paid);
                router.push("/contrato");
              }}
            >
              Hacer otro contrato
            </button>
          </section>
        )}
        {/* Solo Nuevo León (folio NL-), donde hay cobertura */}
        {folio.startsWith("NL-") && (
          <section className="py-5">
            <h2 className="font-semibold">¿Necesitas respaldo, no solo el documento?</h2>
            <p className="mt-1 text-sm text-text-muted">
              En Nuevo León también ofrecemos la Póliza Jurídica de Renters, que incluye un contrato personalizado y los servicios de tu paquete.
            </p>
            <a
              href={`https://wa.me/528110610111?text=${encodeURIComponent(
                `Hola, acabo de generar mi contrato de arrendamiento (folio ${folio}) y me interesa la Póliza Jurídica de Renters en Nuevo León.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackUpsellClick("poliza-nl", folio)}
              className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover"
            >
              Preguntar por WhatsApp <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          </section>
        )}
      </div>
    </Shell>
  );
}

export default function SuccessPage() {
  return (
    <Suspense>
      <SuccessContent />
    </Suspense>
  );
}

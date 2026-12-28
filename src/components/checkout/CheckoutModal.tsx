"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/shared/Modal";
import { PRECIO } from "@/lib/compra";
import { getAttribution, getMetaCookies } from "@/lib/attributionClient";
import { getAbVariant } from "@/lib/abVariant";
import { trackBeginCheckout } from "@/lib/analytics";
import { getStateName } from "@/lib/states";
import { useContractStore } from "@/store/useContractStore";

export function CheckoutModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const contract = useContractStore((s) => s.contract);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al volver de Stripe con "atrás" el navegador restaura la página tal cual: sin esto el botón
  // se quedaba girando para siempre.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setIsProcessing(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const handlePay = async () => {
    setIsProcessing(true);
    setError(null);
    trackBeginCheckout(contract.state, "basico");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contract, plan: "basico", variant: getAbVariant(), attribution: getAttribution(), meta: getMetaCookies() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "No pudimos iniciar el pago. No se hizo ningún cargo. Intenta de nuevo.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof TypeError ? "Sin conexión. Revisa tu internet e intenta de nuevo." : (err as Error).message);
      setIsProcessing(false);
    }
  };

  return (
    <Modal open={isOpen} onClose={() => !isProcessing && onClose()} title="Confirmar y pagar">
      <div className="space-y-5 p-5">
        <div className="flex items-baseline justify-between gap-4">
          <p>Contrato de arrendamiento, {getStateName(contract.state)}</p>
          <p className="shrink-0 text-xl font-semibold tabular-nums">${PRECIO} MXN</p>
        </div>
        <p className="text-sm text-text-muted">Pago único, IVA incluido. Al terminar descargas el PDF y te llega a {contract.landlord.email}.</p>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={handlePay}
          disabled={isProcessing}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:opacity-70"
        >
          {isProcessing ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Abriendo Stripe…
            </>
          ) : (
            `Pagar $${PRECIO} MXN con tarjeta`
          )}
        </button>
        <p className="text-center text-[13px] text-text-muted">El pago se hace en la página segura de Stripe.</p>
      </div>
    </Modal>
  );
}

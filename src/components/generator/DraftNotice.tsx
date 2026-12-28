"use client";

import { useState } from "react";
import { useContractStore } from "@/store/useContractStore";
import { useTouched } from "./fields/issues";

// Aviso al volver con un borrador guardado o desde un pago cancelado.
export function DraftNotice({ cancelled, resumed, onDismiss }: { cancelled: boolean; resumed: boolean; onDismiss: () => void }) {
  const resetContract = useContractStore((s) => s.resetContract);
  const [confirming, setConfirming] = useState(false);
  if (!resumed) return null;
  const button = "min-h-11 rounded-lg px-3 text-sm font-semibold";
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-border-layout bg-surface-subtle px-4 py-2" data-testid="borrador">
      {confirming ? (
        <>
          <p className="text-sm">¿Borrar todo lo que llevas escrito?</p>
          <div>
            <button type="button" className={`${button} text-text-muted hover:text-text-main`} onClick={() => setConfirming(false)}>
              Conservar
            </button>
            <button
              type="button"
              className={`${button} text-red-700 hover:text-red-900`}
              onClick={() => {
                resetContract();
                useTouched.getState().clear();
                onDismiss();
              }}
            >
              Sí, borrar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="py-2 text-sm">
            {cancelled ? "No se hizo ningún cargo. Tu contrato sigue aquí." : "Recuperamos el contrato que dejaste a medias."}
          </p>
          <div>
            <button type="button" className={`${button} text-text-muted hover:text-text-main`} onClick={() => setConfirming(true)}>
              Empezar de nuevo
            </button>
            <button type="button" className={`${button} text-brand-primary hover:text-brand-primary-hover`} onClick={onDismiss}>
              Continuar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

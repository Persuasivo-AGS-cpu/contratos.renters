"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { STATES, type StateId } from "@/lib/states";
import { useContractStore } from "@/store/useContractStore";

// El borrador vive en el navegador: en el servidor siempre está vacío. Hasta que el navegador
// lo lee no se dibuja el formulario, para no enseñar un paso 1 vacío y saltar después.
const subscribe = () => () => {};
export const useIsClient = () => useSyncExternalStore(subscribe, () => true, () => false);

// Entradas al generador: ?estado= (anuncios y tarjetas de la home) y ?cancelled=1 (vuelta de Stripe).
export function useGeneratorEntry() {
  const params = useSearchParams();
  const updateContract = useContractStore((s) => s.updateContract);
  // Se decide una sola vez al abrir: lo que se escriba después no cuenta como "borrador recuperado".
  const [resumed, setResumed] = useState(() => {
    const { contract: c } = useContractStore.getState();
    return !!(c.property.address.street || c.landlord.name || c.tenant.name || c.property.type);
  });

  const requested = params.get("estado");
  const stateFromUrl = !!requested && Object.hasOwn(STATES, requested) && STATES[requested as StateId].available;
  useEffect(() => {
    if (stateFromUrl) updateContract("state", requested);
    // Solo al entrar: elegir otro estado después no debe revertirse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { cancelled: params.get("cancelled") === "1", stateFromUrl, resumed, dismiss: () => setResumed(false) };
}

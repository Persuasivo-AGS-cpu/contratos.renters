"use client";

import { useState } from "react";
import { getAttribution } from "@/lib/attributionClient";
import { isEmail } from "@/lib/contractValidation";
import { STATES, type StateId } from "@/lib/states";
import { useContractStore } from "@/store/useContractStore";
import { WaitlistCapture } from "@/components/generator/WaitlistCapture";
import { ChoiceGroup, inputClass } from "../fields/Field";

const ALL = Object.entries(STATES).map(([id, s]) => ({ id: id as StateId, ...s }));

export function StateField({ hideLegend, onSelect }: { hideLegend?: boolean; onSelect?: () => void }) {
  const state = useContractStore((s) => s.contract.state);
  const update = useContractStore((s) => s.updateContract);
  const [waitlist, setWaitlist] = useState<StateId | null>(null);
  return (
    <>
      <ChoiceGroup
        field="state"
        legend="Estado de la propiedad"
        hideLegend={hideLegend}
        options={ALL.filter((s) => s.available).map((s) => ({ value: s.id, label: s.name }))}
        value={state}
        onValue={(id) => {
          update("state", id);
          onSelect?.();
        }}
      />
      <p className="mt-4 text-sm text-text-muted">
        ¿Está en otro lugar? Te avisamos cuando abramos en{" "}
        {ALL.filter((s) => !s.available).map((s, i) => (
          <span key={s.id}>
            {i > 0 && " o "}
            <button type="button" className="min-h-11 font-semibold text-brand-primary underline underline-offset-2" onClick={() => setWaitlist(s.id)}>
              {s.name}
            </button>
          </span>
        ))}
        .
      </p>
      {waitlist && <WaitlistCapture key={waitlist} estado={waitlist} onClose={() => setWaitlist(null)} />}
    </>
  );
}

// Contacto opcional para quien quiera ayuda. No liga ni guarda el avance: eso ya lo hace el
// navegador solo, y antes este cuadro prometía lo contrario.
export function LeadCapture() {
  const contract = useContractStore((s) => s.contract);
  const update = useContractStore((s) => s.updateContract);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "invalid" | "saved">("idle");

  const save = () => {
    if (!isEmail(email)) return setStatus("invalid");
    setStatus("saved");
    if (!contract.landlord.email) update("landlord", { email: email.trim() });
    fetch("/api/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), estado: contract.state || null, attribution: getAttribution() }),
    }).catch(() => {});
  };

  if (status === "saved") return <p className="mt-8 text-sm text-text-muted" role="status">Listo, tenemos tu correo.</p>;
  return (
    <div className="mt-8 border-t border-border-layout pt-6">
      <label htmlFor="correo-ayuda" className="text-sm font-semibold">
        ¿Quieres que te ayudemos a terminarlo? <span className="font-normal text-text-muted">(opcional)</span>
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="correo-ayuda"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setStatus("idle");
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // Enter aquí envía el correo, no avanza el paso
            save();
          }}
          aria-describedby={status === "invalid" ? "correo-ayuda-error" : undefined}
          className={inputClass(status === "invalid" ? "x" : undefined)}
        />
        <button type="button" onClick={save} className="h-12 shrink-0 rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:border-brand-primary">
          Enviar
        </button>
      </div>
      {status === "invalid" && <p id="correo-ayuda-error" role="alert" className="mt-1.5 text-[13px] text-red-700">Escribe un correo válido.</p>}
    </div>
  );
}

"use client";

import { createElement } from "react";
import { Lock } from "lucide-react";
import { useContractStore } from "@/store/useContractStore";
import { sanitizeContract, type ContractState } from "@/lib/contract";
import { getPreviewTemplate } from "./templates/getStateTemplate";

// El generador SIEMPRE muestra el documento recortado: la plantilla corta tras la cláusula CUARTA
// y las demás nunca llegan al navegador sin pago. La entrega es solo por /imprimir y /api/pdf.
const LOCKED_CLAUSES = [
  "QUINTA. - DEPÓSITO.",
  "SEXTA. - PLAZO DEL CONTRATO.",
  "SÉPTIMA. - REPORTE DE DESPERFECTOS.",
  "OCTAVA. - PAGO DE SERVICIOS.",
  "NOVENA. - INCUMPLIMIENTO Y PENALIDADES.",
  "DÉCIMA. - FIADOR Y OBLIGADO SOLIDARIO.",
];

// Lo mismo que recibirá el servidor; un número todavía vacío se ve como línea y no como "NaN".
function previewData(contract: ContractState): ContractState {
  const clean = sanitizeContract(contract);
  const t = clean.terms;
  const blank = "____" as unknown as number;
  return {
    ...clean,
    terms: { ...t, monthly_rent: t.monthly_rent || 0, deposit_amount: t.deposit_amount || 0, payment_day: t.payment_day || blank },
  };
}

export function ContractPreview() {
  const contract = useContractStore((s) => s.contract);
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-text-main">Vista previa</h2>
        <p className="text-[13px] text-text-muted">{contract.state ? "Se actualiza mientras escribes" : "Ejemplo: elige tu estado"}</p>
      </div>
      <div className="select-none rounded-lg border border-border-layout bg-white p-5 sm:p-8" data-testid="vista-previa">
        {createElement(getPreviewTemplate(contract.state), { contract: previewData(contract), preview: true })}
        <div className="relative mt-6">
          <div className="space-y-3" aria-hidden="true">
            {LOCKED_CLAUSES.filter((t) => contract.guarantor.includes || !t.includes("FIADOR")).map((title) => (
              <div key={title}>
                <p className="font-serif text-[11px] font-bold text-slate-500">{title}</p>
                <div className="mt-1.5 h-2 rounded bg-slate-100" />
                <div className="mt-1.5 h-2 w-11/12 rounded bg-slate-100" />
              </div>
            ))}
          </div>
          <p className="mt-5 flex items-center gap-2 border-t border-border-layout pt-4 text-sm text-text-main">
            <Lock className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden /> El texto de estas cláusulas se entrega completo al pagar.
          </p>
        </div>
      </div>
    </div>
  );
}

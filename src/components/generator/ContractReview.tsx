"use client";

import type { ReactNode } from "react";
import { AlertCircle, Info } from "lucide-react";
import { getStateName } from "@/lib/states";
import type { ContractIssue } from "@/lib/contractValidation";
import { sanitizeContract } from "@/lib/contract";
import { formatDateEs } from "@/utils/dates";
import { analyzeClabe } from "@/utils/clabeValidator";
import { useContractStore } from "@/store/useContractStore";
import { useContractCheck } from "./fields/issues";
import { inventoryCount, PROPERTY_TYPE_LABELS } from "./fields/ContractFields";

const pesos = (n: number) => (n > 0 ? n.toLocaleString("es-MX", { style: "currency", currency: "MXN" }) : "");

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-text-muted">{label}</dt>
      <dd className="break-words font-medium">{children || <span className="font-normal text-red-700">Falta</span>}</dd>
    </div>
  );
}

function Block({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="py-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar ${title.toLowerCase()}`}
          className="-mr-2 min-h-11 px-2 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover"
        >
          Editar
        </button>
      </div>
      <dl>{children}</dl>
    </section>
  );
}

export function IssueList({ issues, onFix }: { issues: ContractIssue[]; onFix: (issue: ContractIssue) => void }) {
  if (issues.length === 0) return null;
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4" data-testid="faltantes">
      <p className="flex items-center gap-2 font-semibold text-red-800">
        <AlertCircle className="h-5 w-5 shrink-0" aria-hidden />
        {issues.length === 1 ? "Falta 1 dato para poder pagar" : `Faltan ${issues.length} datos para poder pagar`}
      </p>
      <ul className="mt-1">
        {issues.map((i) => (
          <li key={i.field + i.message}>
            <button type="button" onClick={() => onFix(i)} className="min-h-11 text-left text-sm text-red-800 underline underline-offset-2">
              {i.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Revisión final: todo lo que se imprime en el contrato, con acceso directo a corregirlo.
export function ContractReview({ onEdit }: { onEdit: (step: number, field?: string) => void }) {
  const raw = useContractStore((s) => s.contract);
  const { warnings } = useContractCheck();
  // Lo que realmente se enviará: si el inquilino quedó pendiente, aquí ya no aparece.
  const c = sanitizeContract(raw);
  const a = c.property.address;
  const address = [[a.street, a.ext_num, a.int_num && `Int. ${a.int_num}`].filter(Boolean).join(" "), a.neighborhood && `Col. ${a.neighborhood}`, a.municipality, a.zip_code && `C.P. ${a.zip_code}`]
    .filter(Boolean)
    .join(", ");
  const t = c.terms;
  const blank = <span className="font-normal text-text-muted">En blanco, para llenar a mano</span>;

  return (
    <div>
      {warnings.length > 0 && (
        <div className="mb-2 rounded-lg border border-border-layout bg-surface-subtle p-4 text-sm" data-testid="avisos">
          <p className="flex items-center gap-2 font-semibold">
            <Info className="h-5 w-5 shrink-0 text-brand-primary" aria-hidden /> Antes de pagar, ten en cuenta
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-7 text-text-muted">
            {warnings.map((w) => (
              <li key={w.field + w.message}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="divide-y divide-border-layout">
        <Block title="Propiedad" onEdit={() => onEdit(2)}>
          <Row label="Estado">{c.state && getStateName(c.state)}</Row>
          <Row label="Tipo">{PROPERTY_TYPE_LABELS[c.property.type]}</Row>
          <Row label="Dirección">{address}</Row>
          <Row label="Muebles">{c.property.furnished ? `Amueblado, ${inventoryCount(c.property)} artículos` : "Sin muebles"}</Row>
        </Block>
        <Block title="Arrendador" onEdit={() => onEdit(3)}>
          <Row label="Nombre">{c.landlord.name}</Row>
          <Row label="Clave de elector">{c.landlord.id_number_pending ? blank : c.landlord.id_number}</Row>
          <Row label="Correo">{c.landlord.email}</Row>
          <Row label="Teléfono">{c.landlord.phone}</Row>
          <Row label="Domicilio">{c.landlord.address}</Row>
        </Block>
        <Block title="Inquilino" onEdit={() => onEdit(4)}>
          {c.tenant.pending ? (
            <Row label="Datos">{blank}</Row>
          ) : (
            <>
              <Row label="Nombre">{c.tenant.name}</Row>
              <Row label="Clave de elector">{c.tenant.id_number_pending ? blank : c.tenant.id_number}</Row>
              <Row label="Correo">{c.tenant.email}</Row>
              <Row label="Teléfono">{c.tenant.phone}</Row>
            </>
          )}
        </Block>
        <Block title="Renta y plazo" onEdit={() => onEdit(5)}>
          <Row label="Renta mensual">{pesos(t.monthly_rent)}</Row>
          <Row label="Depósito">{pesos(t.deposit_amount)}</Row>
          <Row label="Inicio">{t.lease_start_date && formatDateEs(t.lease_start_date)}</Row>
          <Row label="Duración">{t.lease_duration_months} meses</Row>
        </Block>
        <Block title="Condiciones" onEdit={() => onEdit(6)}>
          <Row label="Pago">{t.bank_details_pending ? blank : t.bank_clabe && `${t.bank_name} ${analyzeClabe(t.bank_clabe).formattedClabe}`}</Row>
          <Row label="Día de pago">{t.payment_day}</Row>
          <Row label="Pena por retraso">{Number.isFinite(t.late_penalty_percent) && `${t.late_penalty_percent} % mensual`}</Row>
          <Row label="Pena por salida">{Number.isFinite(t.early_termination_penalty_months) && `${t.early_termination_penalty_months} meses de renta`}</Row>
          <Row label="Fiador">{c.guarantor.includes ? c.guarantor.name : "Sin fiador"}</Row>
          {c.additional_clauses && (
            <Row label="Adicionales">
              <span className="whitespace-pre-line">{c.additional_clauses}</span>
            </Row>
          )}
        </Block>
      </div>
    </div>
  );
}

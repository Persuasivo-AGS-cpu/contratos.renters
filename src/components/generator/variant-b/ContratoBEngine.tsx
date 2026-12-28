"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Eye } from "lucide-react";
import { useContractStore } from "@/store/useContractStore";
import { getLegalStateName } from "@/lib/states";
import { PRECIO } from "@/lib/compra";
import { trackFunnelStep } from "@/lib/funnel";
import { trackEvent, trackGeneratorStep } from "@/lib/analytics";
import type { ContractIssue } from "@/lib/contractValidation";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { PurchaseValue } from "@/components/checkout/PurchaseValue";
import { Modal } from "@/components/shared/Modal";
import { ContractPreview } from "../ContractPreview";
import { ContractReview, IssueList } from "../ContractReview";
import { DraftNotice } from "../DraftNotice";
import { StateField } from "../steps/StateStep";
import {
  AddressFields,
  ClausesField,
  FurnishedFields,
  GuarantorFields,
  PaymentFields,
  PersonFields,
  PropertyTypeField,
  RentFields,
  TenantStatusField,
} from "../fields/ContractFields";
import { showIssues, useContractCheck } from "../fields/issues";
import { useGeneratorEntry, useIsClient } from "../useGeneratorEntry";

// Variante B del generador: todo en una página (la A de /contrato va por pasos). El reparto lo
// hace src/proxy.ts. Mismos campos, reglas y pago que la A: lo único que se compara es el recorrido.

// `step` es el número que guarda funnel_events, igual al de la variante A.
const SECTIONS = [
  { id: "estado", step: 1, title: "¿En qué estado está la propiedad?", label: "Estado" },
  { id: "propiedad", step: 2, title: "La propiedad", label: "Propiedad" },
  { id: "arrendador", step: 3, title: "El arrendador", label: "Arrendador" },
  { id: "inquilino", step: 4, title: "¿Ya tienes inquilino?", label: "Inquilino" },
  { id: "renta", step: 5, title: "Renta y plazo", label: "Renta y plazo" },
  { id: "condiciones", step: 6, title: "Pago y condiciones", label: "Pago y condiciones" },
  { id: "revision", step: 7, title: "Revisa tu contrato", label: "Revisión" },
] as const;

const payButton = "min-h-12 rounded-lg bg-brand-primary px-6 font-semibold text-white transition-colors hover:bg-brand-primary-hover";

function OnePage() {
  const { contract } = useContractStore();
  const { issues } = useContractCheck();
  const entry = useGeneratorEntry();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [finalVisible, setFinalVisible] = useState(false);
  const finalRef = useRef<HTMLButtonElement>(null);
  const fired = useRef(new Set<number>());
  const stateRef = useRef(contract.state);

  useEffect(() => {
    stateRef.current = contract.state;
  }, [contract.state]);

  // Un evento por sección que llega a leerse. El paso 1 cuenta al cargar, igual que en la A: si
  // dependiera del scroll, quien no baja quedaba fuera de la medición y la B parecía mejor.
  useEffect(() => {
    const fire = (step: number) => {
      if (fired.current.has(step)) return;
      fired.current.add(step);
      trackFunnelStep(step, stateRef.current || undefined);
      trackGeneratorStep(step, stateRef.current || undefined);
    };
    fire(1);
    // La franja central de la pantalla: sirve también para secciones más altas que el celular.
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && fire(Number((e.target as HTMLElement).dataset.step))),
      { rootMargin: "-45% 0px -45% 0px" }
    );
    document.querySelectorAll("section[data-step]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!finalRef.current) return;
    const observer = new IntersectionObserver(([e]) => setFinalVisible(e.isIntersecting));
    observer.observe(finalRef.current);
    return () => observer.disconnect();
  }, []);

  const goTo = (step: number) => {
    const el = document.getElementById(`seccion-${SECTIONS[step - 1].id}`);
    el?.scrollIntoView({ block: "start" });
    el?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };
  const complete = issues.length === 0;
  // Pagar si está completo; si no, marcar todo lo que falta e ir al primer dato.
  const onCta = (source: "barra" | "panel" | "final") => {
    trackEvent("generator_cta_click", { fuente: source, completo: complete ? 1 : 0 });
    if (complete) setCheckoutOpen(true);
    else showIssues(issues);
  };
  const ctaText = complete ? `Pagar $${PRECIO} MXN` : issues.length === 1 ? "Falta 1 dato" : `Faltan ${issues.length} datos`;
  const sectionDone = (step: number) => !issues.some((i) => i.step === step);
  const done = SECTIONS.filter((s) => s.step < 7 && sectionDone(s.step)).length;
  const progress = `${(done / 6) * 100}%`;

  const body: Record<(typeof SECTIONS)[number]["id"], ReactNode> = {
    estado: <StateField hideLegend />,
    propiedad: (
      <div className="space-y-8">
        <PropertyTypeField />
        <AddressFields />
        <FurnishedFields />
      </div>
    ),
    arrendador: <PersonFields who="landlord" />,
    inquilino: (
      <div className="space-y-6">
        <TenantStatusField hideLegend value={contract.tenant.pending ? "sin" : "con"} />
        {!contract.tenant.pending && <PersonFields who="tenant" />}
      </div>
    ),
    renta: <RentFields />,
    condiciones: (
      <div className="space-y-8">
        <PaymentFields />
        <GuarantorFields />
        <ClausesField />
      </div>
    ),
    revision: (
      <>
        <IssueList issues={issues} onFix={(i: ContractIssue) => showIssues([i])} />
        <ContractReview onEdit={goTo} />
        <PurchaseValue legalStateName={contract.state ? getLegalStateName(contract.state) : "tu estado"} furnished={contract.property.furnished} includesGuarantor={contract.guarantor.includes} />
        <button ref={finalRef} type="button" onClick={() => onCta("final")} className={`${payButton} mt-8 w-full`}>
          {complete ? `Pagar $${PRECIO} MXN con tarjeta` : ctaText}
        </button>
      </>
    ),
  };

  return (
    <div className="mx-auto w-full max-w-7xl lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <main className="px-5 pb-28 pt-8 sm:px-8 lg:pb-16 lg:pt-12">
        <div className="mx-auto max-w-2xl">
          <DraftNotice cancelled={entry.cancelled} resumed={entry.resumed} onDismiss={entry.dismiss} />
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Tu contrato de arrendamiento</h1>
          <p className="mt-3 text-text-muted">Llena los datos y revisa cómo queda antes de pagar. ${PRECIO} MXN, pago único.</p>
          {SECTIONS.map((s) => (
            <section key={s.id} id={`seccion-${s.id}`} data-step={s.step} className="scroll-mt-20 border-b border-border-layout py-10 last:border-0">
              <h2 tabIndex={-1} className="mb-6 text-xl font-bold outline-none sm:text-2xl">
                {s.title}
              </h2>
              {body[s.id]}
            </section>
          ))}
        </div>
      </main>

      {/* Escritorio: qué falta, precio y documento en vivo */}
      <aside className="hidden border-l border-border-layout bg-surface-subtle lg:block">
        <div className="sticky top-16 h-[calc(100dvh-4rem)] space-y-6 overflow-y-auto p-6">
          <div className="rounded-lg border border-border-layout bg-white p-5">
            <ul>
              {SECTIONS.filter((s) => s.step < 7).map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => goTo(s.step)} className="flex min-h-9 w-full items-center gap-2.5 text-left text-sm hover:text-brand-primary">
                    {sectionDone(s.step) ? (
                      <Check className="h-4 w-4 shrink-0 text-brand-primary" aria-label="Completo" />
                    ) : (
                      <span className="mx-1 h-2 w-2 shrink-0 rounded-full border border-slate-400" role="img" aria-label="Pendiente" />
                    )}
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => onCta("panel")} className={`${payButton} mt-4 w-full`}>
              {ctaText}
            </button>
          </div>
          <ContractPreview />
        </div>
      </aside>

      {/* Celular y tableta: se oculta cuando el botón del final ya se ve */}
      {!finalVisible && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border-layout bg-white lg:hidden">
          <div className="h-1 bg-slate-200" aria-hidden="true">
            <div className="h-full bg-brand-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: progress }} />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 py-3">
            <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex min-h-12 items-center gap-2 text-sm font-semibold text-brand-primary">
              <Eye className="h-4 w-4" aria-hidden /> Ver contrato
            </button>
            <button type="button" onClick={() => onCta("barra")} className={payButton}>
              {ctaText}
            </button>
          </div>
        </div>
      )}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Tu contrato hasta ahora" wide>
        <div className="p-4">
          <ContractPreview />
        </div>
      </Modal>
      <CheckoutModal isOpen={checkoutOpen} onClose={() => setCheckoutOpen(false)} />
    </div>
  );
}

export function ContratoBEngine() {
  return useIsClient() ? <OnePage /> : <div className="min-h-[80dvh]" aria-busy="true" />;
}

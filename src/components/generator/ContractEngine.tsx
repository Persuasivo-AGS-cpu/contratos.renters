"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import { useContractStore } from "@/store/useContractStore";
import { trackGeneratorStep } from "@/lib/analytics";
import { trackFunnelStep } from "@/lib/funnel";
import { getLegalStateName } from "@/lib/states";
import type { ContractIssue } from "@/lib/contractValidation";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { PurchaseValue } from "@/components/checkout/PurchaseValue";
import { Modal } from "@/components/shared/Modal";
import { ContractPreview } from "./ContractPreview";
import { ContractReview, IssueList } from "./ContractReview";
import { DraftNotice } from "./DraftNotice";
import { LeadCapture, StateField } from "./steps/StateStep";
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
} from "./fields/ContractFields";
import { showIssues, useContractCheck, useTouched } from "./fields/issues";
import { useGeneratorEntry, useIsClient } from "./useGeneratorEntry";

const STEPS: { name: string; title: string; subtitle: string }[] = [
  { name: "Estado", title: "¿En qué estado está la propiedad?", subtitle: "Con eso cargamos la plantilla de ese estado." },
  { name: "Propiedad", title: "La propiedad", subtitle: "El inmueble que se va a rentar." },
  { name: "Arrendador", title: "El arrendador", subtitle: "Quien renta la propiedad." },
  { name: "Inquilino", title: "El inquilino", subtitle: "Quien va a vivir o trabajar ahí." },
  { name: "Renta", title: "Renta y plazo", subtitle: "Lo que se paga y desde cuándo." },
  { name: "Condiciones", title: "Pago y condiciones", subtitle: "Dónde se paga y qué pasa si algo falla." },
  { name: "Revisión", title: "Revisa tu contrato", subtitle: "Esto es lo que se va a imprimir. Corrige lo que haga falta." },
];

function TenantStep() {
  const pending = useContractStore((s) => s.contract.tenant.pending);
  return (
    <div className="space-y-6">
      <TenantStatusField value={pending ? "sin" : "con"} />
      {!pending && <PersonFields who="tenant" />}
    </div>
  );
}

const nextButton =
  "min-h-12 rounded-lg bg-brand-primary px-8 font-semibold text-white transition-colors hover:bg-brand-primary-hover";

function Wizard() {
  const { contract, currentStep: step, setStep, nextStep, prevStep } = useContractStore();
  const { issues } = useContractCheck();
  const entry = useGeneratorEntry();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const state = contract.state;

  useEffect(() => {
    trackGeneratorStep(step, state || undefined);
    trackFunnelStep(step, state || undefined);
  }, [step, state]);

  // Paso nuevo: arriba y con el foco en su título, para teclado y lectores de pantalla.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  // Quien llega con el estado ya elegido (home, anuncio) no tiene que volver a elegirlo.
  useEffect(() => {
    if (entry.stateFromUrl) setStep(Math.max(useContractStore.getState().currentStep, 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al elegir estado se avanza solo. Si la persona ya pulsó "Siguiente", no se avanza otra vez.
  const leaveStateStep = () =>
    setTimeout(() => {
      if (useContractStore.getState().currentStep === 1) setStep(2);
    }, 250);

  const stepIssues = issues.filter((i) => i.step === step);
  const advance = () => (stepIssues.length > 0 ? showIssues(stepIssues) : nextStep());
  // Desde la revisión: abre el paso y, si hay un dato señalado, lo enfoca.
  const goTo = (target: number) => {
    setStep(target);
    showIssues(issues.filter((i) => i.step === target));
  };
  const fix = (issue: ContractIssue) => {
    setStep(issue.step);
    showIssues([issue]);
  };
  const touched = useTouched((s) => s.fields);
  const visibleErrors = stepIssues.filter((i) => touched[i.field]).length;

  const content: Record<number, ReactNode> = {
    1: (
      <>
        <StateField hideLegend onSelect={leaveStateStep} />
        {state && <LeadCapture />}
      </>
    ),
    2: (
      <div className="space-y-8">
        <PropertyTypeField />
        <AddressFields />
        <FurnishedFields />
      </div>
    ),
    3: <PersonFields who="landlord" />,
    4: <TenantStep />,
    5: <RentFields />,
    6: (
      <div className="space-y-8">
        <PaymentFields />
        <GuarantorFields />
        <ClausesField />
      </div>
    ),
    7: (
      <>
        <IssueList issues={issues} onFix={fix} />
        <ContractReview onEdit={goTo} />
        <PurchaseValue legalStateName={getLegalStateName(state)} furnished={contract.property.furnished} includesGuarantor={contract.guarantor.includes} />
      </>
    ),
  };
  const current = STEPS[step - 1] ?? STEPS[0];

  return (
    <div className="w-full lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <main className="px-5 pb-28 pt-6 sm:px-8 lg:pb-16 lg:pt-10">
        <div className="mx-auto max-w-2xl">
          <DraftNotice cancelled={entry.cancelled} resumed={entry.resumed} onDismiss={entry.dismiss} />
          <div className="mb-8 flex items-center gap-4">
            <div
              role="progressbar"
              aria-label="Avance del contrato"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((step / STEPS.length) * 100)}
              aria-valuetext={current.name}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
            >
              <div className="h-full bg-brand-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(step / STEPS.length) * 100}%` }} />
            </div>
            {state && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover lg:hidden"
              >
                <Eye className="h-4 w-4" aria-hidden /> Ver contrato
              </button>
            )}
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">
            {current.title}
          </h1>
          <p className="mb-8 mt-2 text-text-muted">{current.subtitle}</p>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (step < 7) advance();
            }}
          >
            {content[step] ?? content[1]}

            {/* En el celular los botones quedan fijos abajo: siempre a la vista, sin importar el largo del paso. */}
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border-layout bg-white px-5 py-3 lg:static lg:mt-10 lg:px-0 lg:pt-6">
              {step > 1 ? (
                <button type="button" onClick={prevStep} className="inline-flex min-h-12 items-center gap-2 font-semibold text-text-muted hover:text-text-main">
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Anterior
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-4">
                {visibleErrors > 0 && (
                  <span className="hidden text-sm text-red-700 sm:inline">
                    {visibleErrors === 1 ? "Revisa 1 dato" : `Revisa ${visibleErrors} datos`}
                  </span>
                )}
                {step < 7 ? (
                  <button type="submit" className={nextButton}>
                    Siguiente
                  </button>
                ) : (
                  <button type="button" className={nextButton} onClick={() => (issues.length > 0 ? fix(issues[0]) : setCheckoutOpen(true))}>
                    {issues.length > 0 ? "Completar datos" : "Continuar al pago"}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </main>

      <aside className="hidden border-l border-border-layout bg-surface-subtle lg:block">
        <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto p-6">
          <ContractPreview />
        </div>
      </aside>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Tu contrato hasta ahora" wide>
        <div className="p-4">
          <ContractPreview />
        </div>
      </Modal>
      <CheckoutModal isOpen={checkoutOpen} onClose={() => setCheckoutOpen(false)} />
    </div>
  );
}

export function ContractEngine() {
  return useIsClient() ? <Wizard /> : <div className="min-h-[80dvh]" aria-busy="true" />;
}

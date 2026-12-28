"use client";

import { create } from "zustand";
import { sanitizeContract, type ContractState } from "@/lib/contract";
import { contractIssues, contractWarnings, type ContractIssue } from "@/lib/contractValidation";
import { useContractStore } from "@/store/useContractStore";

// Cada campo pregunta por su propio error; el contrato se valida una sola vez por cambio.
const cache = new WeakMap<ContractState, { issues: ContractIssue[]; warnings: ContractIssue[] }>();

export function check(contract: ContractState) {
  let result = cache.get(contract);
  if (!result) {
    // La misma limpieza y las mismas reglas que aplica el checkout en el servidor.
    const clean = sanitizeContract(contract);
    result = { issues: contractIssues(clean), warnings: contractWarnings(clean) };
    cache.set(contract, result);
  }
  return result;
}

export const useContractCheck = () => check(useContractStore((s) => s.contract));

// Qué campos ya se pueden marcar en rojo: los que la persona ya dejó, o todos los del paso al
// intentar avanzar. Mostrar errores antes de escribir solo estorba.
type Touched = {
  fields: Record<string, true>;
  touch: (...fields: string[]) => void;
  clear: () => void;
};
export const useTouched = create<Touched>((set) => ({
  fields: {},
  touch: (...fields) => set((s) => ({ fields: { ...s.fields, ...Object.fromEntries(fields.map((f) => [f, true as const])) } })),
  clear: () => set({ fields: {} }),
}));

export function useFieldError(field: string): string | undefined {
  const touched = useTouched((s) => s.fields[field]);
  const { issues } = useContractCheck();
  return touched ? issues.find((i) => i.field === field)?.message : undefined;
}

export const fieldId = (field: string) => `campo-${field.replace(/\W/g, "-")}`;

// Marca los datos que faltan y lleva el foco al primero.
export function showIssues(issues: ContractIssue[]) {
  if (issues.length === 0) return;
  useTouched.getState().touch(...issues.map((i) => i.field));
  // Tras el render, para que el campo (o el paso recién abierto) ya exista.
  setTimeout(() => {
    const el = document.getElementById(fieldId(issues[0].field));
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  }, 50);
}

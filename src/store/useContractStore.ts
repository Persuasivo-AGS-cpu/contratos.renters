import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { INITIAL_CONTRACT, withDefaults, type ContractState } from '@/lib/contract';

export type { ContractState } from '@/lib/contract';

type ContractStore = {
  contract: ContractState;
  currentStep: number;
  updateContract: (section: keyof ContractState, data: unknown) => void;
  resetContract: () => void;
  // Empieza un contrato nuevo con el inmueble, el arrendador y las condiciones de otro.
  duplicateContract: (from: ContractState) => void;
  setStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;
};

type Persisted = Pick<ContractStore, 'contract' | 'currentStep'>;

const KEY = 'renters-contract-storage';
// Un borrador abandonado no se queda para siempre en el navegador.
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// Claves de elector y datos bancarios. Van a sessionStorage, que se borra al cerrar la pestaña:
// sobreviven a recargar la página y a regresar de Stripe sin pagar, pero no quedan guardados en
// equipos compartidos. El resto del borrador va a localStorage.
function splitSensitive(c: ContractState) {
  return {
    safe: {
      ...c,
      landlord: { ...c.landlord, id_number: '' },
      tenant: { ...c.tenant, id_number: '' },
      guarantor: { ...c.guarantor, id_number: '' },
      terms: { ...c.terms, bank_clabe: '', bank_account: '', is_valid_clabe: false },
    },
    sensitive: {
      landlord: c.landlord.id_number,
      tenant: c.tenant.id_number,
      guarantor: c.guarantor.id_number,
      bank_clabe: c.terms.bank_clabe,
      bank_account: c.terms.bank_account,
      is_valid_clabe: c.terms.is_valid_clabe,
    },
  };
}

const storage: PersistStorage<Persisted> = {
  getItem: (name) => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(name);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { state: Persisted; version?: number; savedAt?: number };
      if (parsed.savedAt && Date.now() - parsed.savedAt > DRAFT_MAX_AGE_MS) {
        localStorage.removeItem(name);
        return null;
      }
      const contract = withDefaults(parsed.state?.contract);
      // Borradores viejos con "efectivo": las plantillas aprobadas solo contemplan transferencia.
      contract.terms.payment_method = 'transferencia';
      const s = JSON.parse(sessionStorage.getItem(name) ?? 'null') as ReturnType<typeof splitSensitive>['sensitive'] | null;
      if (s) {
        contract.landlord.id_number = s.landlord || '';
        contract.tenant.id_number = s.tenant || '';
        contract.guarantor.id_number = s.guarantor || '';
        contract.terms.bank_clabe = s.bank_clabe || '';
        contract.terms.bank_account = s.bank_account || '';
        contract.terms.is_valid_clabe = !!s.is_valid_clabe;
      }
      return { state: { contract, currentStep: parsed.state?.currentStep || 1 }, version: parsed.version };
    } catch {
      return null; // almacenamiento bloqueado o dañado: se empieza de cero, sin romper la página
    }
  },
  setItem: (name, value) => {
    if (typeof window === 'undefined') return;
    try {
      const { safe, sensitive } = splitSensitive(value.state.contract);
      localStorage.setItem(name, JSON.stringify({ ...value, state: { ...value.state, contract: safe }, savedAt: Date.now() }));
      sessionStorage.setItem(name, JSON.stringify(sensitive));
    } catch {
      // modo privado o cuota llena: el formulario sigue funcionando en memoria
    }
  },
  removeItem: (name) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(name);
      sessionStorage.removeItem(name);
    } catch {}
  },
};

export const useContractStore = create<ContractStore>()(
  persist(
    (set) => ({
      contract: INITIAL_CONTRACT,
      currentStep: 1,
      updateContract: (section, data) =>
        set((state) => ({
          contract: {
            ...state.contract,
            [section]:
              data && typeof data === 'object' && !Array.isArray(data)
                ? { ...(state.contract[section] as object), ...data }
                : data,
          },
        })),
      resetContract: () => set({ contract: INITIAL_CONTRACT, currentStep: 1 }),
      duplicateContract: (from) =>
        set({
          contract: {
            ...from,
            tenant: INITIAL_CONTRACT.tenant,
            guarantor: INITIAL_CONTRACT.guarantor,
            terms: { ...from.terms, lease_start_date: '' },
            status: 'pending',
          },
          currentStep: 4,
        }),
      setStep: (step) => set({ currentStep: Math.min(Math.max(step, 1), 7) }),
      nextStep: () => set((state) => ({ currentStep: Math.min(state.currentStep + 1, 7) })),
      prevStep: () => set((state) => ({ currentStep: Math.max(state.currentStep - 1, 1) })),
    }),
    { name: KEY, storage, partialize: ({ contract, currentStep }) => ({ contract, currentStep }) }
  )
);

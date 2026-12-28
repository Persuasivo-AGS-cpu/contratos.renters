// Modelo de datos del contrato: un solo lugar para el tipo, los valores iniciales y la
// limpieza de lo que llega del navegador. Sin dependencias de React ni del store, para que
// lo usen igual el generador, el servidor, las plantillas y las pruebas.
import { getLegalStateName, STATES, type StateId } from './states';

// Versión del texto legal con el que se genera un contrato nuevo. Se guarda dentro de
// contract_data para que un contrato ya vendido se siga imprimiendo con su texto original
// aunque la plantilla cambie. Ver docs en CONTRACT_GENERATION.md antes de tocarla.
export const CURRENT_TEMPLATE_VERSION = 'v1';

export type InventoryItem = { id: string; name: string; qty: number };

export type ContractState = {
  state: StateId | '';
  property: {
    address: {
      street: string;
      ext_num: string;
      int_num: string;
      neighborhood: string;
      municipality: string;
      zip_code: string;
      state: string;
    };
    type: 'departamento' | 'casa' | 'local' | 'oficina' | '';
    furnished: boolean;
    inventory: Record<string, number>;
    additional_items: InventoryItem[];
  };
  landlord: { name: string; id_number: string; id_number_pending: boolean; email: string; phone: string; address: string };
  tenant: { name: string; id_number: string; id_number_pending: boolean; email: string; phone: string; address: string; pending: boolean };
  terms: {
    monthly_rent: number;
    deposit_amount: number;
    lease_duration_months: number;
    lease_start_date: string;
    payment_method: string;
    payment_day: number;
    late_penalty_percent: number;
    bank_name: string;
    bank_account: string;
    bank_clabe: string;
    bank_details_pending: boolean;
    is_valid_clabe: boolean;
    early_termination_penalty_months: number;
  };
  guarantor: { includes: boolean; name: string; id_number: string; address: string; phone: string; email: string };
  additional_clauses: string;
  status: 'pending' | 'paid' | 'completed';
  selectedPlan: 'basico' | null;
  template_version?: string;
};

export const INITIAL_CONTRACT: ContractState = {
  state: '',
  property: {
    address: { street: '', ext_num: '', int_num: '', neighborhood: '', municipality: '', zip_code: '', state: '' },
    type: '',
    furnished: false,
    inventory: {},
    additional_items: [],
  },
  landlord: { name: '', id_number: '', id_number_pending: false, email: '', phone: '', address: '' },
  tenant: { name: '', id_number: '', id_number_pending: false, email: '', phone: '', address: '', pending: false },
  terms: {
    monthly_rent: 0,
    deposit_amount: 0,
    lease_duration_months: 12,
    lease_start_date: '',
    payment_method: 'transferencia',
    payment_day: 5,
    late_penalty_percent: 10,
    // Sin banco por defecto: antes decía BANORTE y, con una CLABE de un banco que no está en
    // el catálogo, el contrato salía con el banco equivocado.
    bank_name: '',
    bank_account: '',
    bank_clabe: '',
    bank_details_pending: false,
    is_valid_clabe: false,
    early_termination_penalty_months: 2,
  },
  guarantor: { includes: false, name: '', id_number: '', address: '', phone: '', email: '' },
  additional_clauses: '',
  status: 'pending',
  selectedPlan: 'basico',
};

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});

// Completa lo que falte con los valores iniciales, sin alterar lo que ya está. Se usa para
// borradores y contratos guardados antes de que existiera algún campo.
export function withDefaults(data: unknown): ContractState {
  const d = rec(data);
  const p = rec(d.property);
  const base = INITIAL_CONTRACT;
  return {
    ...base,
    ...d,
    property: {
      ...base.property,
      ...p,
      address: { ...base.property.address, ...rec(p.address) },
      inventory: rec(p.inventory) as Record<string, number>,
      additional_items: Array.isArray(p.additional_items) ? (p.additional_items as InventoryItem[]) : [],
    },
    landlord: { ...base.landlord, ...rec(d.landlord) },
    tenant: { ...base.tenant, ...rec(d.tenant) },
    terms: { ...base.terms, ...rec(d.terms) },
    guarantor: { ...base.guarantor, ...rec(d.guarantor) },
  } as ContractState;
}

const text = (v: unknown) =>
  (typeof v === 'string' ? v : '')
    .normalize('NFC')
    // Caracteres de control e invisibles: no se ven en pantalla pero ensucian el PDF.
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
    .trim();
const line = (v: unknown) => text(v).replace(/\s+/g, ' ');
const digits = (v: unknown) => line(v).replace(/\D/g, '');
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN);
const ine = (v: unknown) => line(v).replace(/\s/g, '').toUpperCase();

// Reconstruye el contrato solo con campos conocidos. Nada que mande el navegador fuera del
// modelo llega a la base ni al PDF. No recorta textos largos: eso lo rechaza la validación,
// porque cortar un dato en silencio cambiaría el contrato.
export function sanitizeContract(input: unknown): ContractState {
  const d = withDefaults(input);
  const state = (Object.hasOwn(STATES, String(d.state)) ? d.state : '') as ContractState['state'];
  const a = d.property.address;
  const type = ['casa', 'departamento', 'local', 'oficina'].includes(d.property.type) ? d.property.type : '';
  const furnished = d.property.furnished === true;
  const tenantPending = d.tenant.pending === true;
  const landlordIdPending = d.landlord.id_number_pending === true;
  const tenantIdPending = d.tenant.id_number_pending === true;
  const bankPending = d.terms.bank_details_pending === true;
  const hasGuarantor = d.guarantor.includes === true;

  return {
    state,
    property: {
      address: {
        street: line(a.street),
        ext_num: line(a.ext_num),
        int_num: line(a.int_num),
        neighborhood: line(a.neighborhood),
        municipality: line(a.municipality),
        zip_code: digits(a.zip_code),
        // Siempre el estado cuya plantilla se usa: nunca lo que diga el navegador.
        state: state ? getLegalStateName(state) : '',
      },
      type,
      furnished,
      inventory: furnished
        ? Object.fromEntries(
            Object.entries(d.property.inventory)
              .filter(([k, q]) => /^[a-z_]{1,40}$/.test(k) && Number.isInteger(q) && q > 0)
              .slice(0, 50)
          )
        : {},
      additional_items: furnished
        ? d.property.additional_items
            .map((i) => ({ id: line(i?.id).slice(0, 64), name: line(i?.name), qty: num(i?.qty) }))
            .filter((i) => i.name && Number.isInteger(i.qty) && i.qty > 0)
        : [],
    },
    landlord: {
      name: line(d.landlord.name),
      id_number: landlordIdPending ? '' : ine(d.landlord.id_number),
      id_number_pending: landlordIdPending,
      email: line(d.landlord.email).toLowerCase(),
      phone: digits(d.landlord.phone),
      address: line(d.landlord.address),
    },
    // Sin inquilino todavía: su bloque va en blanco completo, sin restos de otro borrador.
    tenant: tenantPending
      ? { ...INITIAL_CONTRACT.tenant, pending: true }
      : {
          name: line(d.tenant.name),
          id_number: tenantIdPending ? '' : ine(d.tenant.id_number),
          id_number_pending: tenantIdPending,
          email: line(d.tenant.email).toLowerCase(),
          phone: digits(d.tenant.phone),
          address: line(d.tenant.address),
          pending: false,
        },
    terms: {
      monthly_rent: num(d.terms.monthly_rent),
      deposit_amount: num(d.terms.deposit_amount),
      lease_duration_months: num(d.terms.lease_duration_months),
      lease_start_date: line(d.terms.lease_start_date),
      payment_method: line(d.terms.payment_method),
      payment_day: num(d.terms.payment_day),
      late_penalty_percent: num(d.terms.late_penalty_percent),
      bank_name: bankPending ? '' : line(d.terms.bank_name),
      bank_account: bankPending ? '' : digits(d.terms.bank_account),
      bank_clabe: bankPending ? '' : digits(d.terms.bank_clabe),
      bank_details_pending: bankPending,
      is_valid_clabe: !bankPending && d.terms.is_valid_clabe === true,
      early_termination_penalty_months: num(d.terms.early_termination_penalty_months),
    },
    guarantor: hasGuarantor
      ? {
          includes: true,
          name: line(d.guarantor.name),
          id_number: ine(d.guarantor.id_number),
          address: line(d.guarantor.address),
          phone: digits(d.guarantor.phone),
          email: line(d.guarantor.email).toLowerCase(),
        }
      : { ...INITIAL_CONTRACT.guarantor },
    additional_clauses: text(d.additional_clauses),
    status: 'pending',
    selectedPlan: 'basico',
    template_version: CURRENT_TEMPLATE_VERSION,
  };
}

// JSON con claves ordenadas: Postgres no conserva el orden dentro de un JSONB, así que es la
// única forma de saber si dos contratos son idénticos.
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

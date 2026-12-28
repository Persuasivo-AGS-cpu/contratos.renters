// Reglas para considerar completo un contrato. Las usan los dos generadores (para mostrar el
// error junto al campo), el checkout (que no confía en el navegador) y el panel de administración.
import type { ContractState } from './contract';
import { STATES, type StateId } from './states';
import { analyzeClabe } from '../utils/clabeValidator';

export type ContractIssue = {
  field: string;
  // Paso del generador donde se corrige (1 a 6).
  step: number;
  message: string;
};

export const MAX_RENT = 10_000_000;
export const MAX_CLAUSES = 5000;
const MAX_TEXT = 200;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CURP_RE = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d$/;

export const isEmail = (v: string) => EMAIL_RE.test(v.trim()) && v.length <= MAX_TEXT;

// Letras de cualquier alfabeto latino (ü, ç, à…), espacios y los signos que aparecen en nombres
// reales. Antes solo pasaban a-z y vocales con acento: "Müller" quedaba "Mller" en el contrato.
export const cleanName = (v: string) => v.normalize('NFC').replace(/[^\p{L}\p{M}\s.,'’&-]/gu, '');

export function isCalendarDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return y >= 2000 && y <= 2100 && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

const intBetween = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
const money = (v: number) => Number.isFinite(v) && v > 0 && v <= MAX_RENT && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;

export function contractIssues(c: ContractState): ContractIssue[] {
  const issues: ContractIssue[] = [];
  const add = (bad: boolean, step: number, field: string, message: string) => {
    if (bad) issues.push({ step, field, message });
  };
  const short = (v: string, min: number) => v.trim().length < min;

  // 1. Estado. Solo los que tienen plantilla propia: sin esto, un estado sin plantilla se vendía con otra.
  add(!STATES[c.state as StateId]?.available, 1, 'state', 'Elige el estado donde está la propiedad.');

  // 2. Propiedad
  const a = c.property.address;
  add(!['casa', 'departamento', 'local', 'oficina'].includes(c.property.type), 2, 'property.type', 'Elige el tipo de propiedad.');
  add(short(a.street, 2), 2, 'property.street', 'Escribe la calle.');
  add(short(a.ext_num, 1), 2, 'property.ext_num', 'Escribe el número exterior (o S/N).');
  add(short(a.neighborhood, 2), 2, 'property.neighborhood', 'Escribe la colonia.');
  add(short(a.municipality, 2), 2, 'property.municipality', 'Escribe el municipio.');
  add(!/^\d{5}$/.test(a.zip_code), 2, 'property.zip_code', 'El código postal tiene 5 dígitos.');
  if (c.property.furnished) {
    const listed =
      Object.values(c.property.inventory).some((q) => q > 0) ||
      c.property.additional_items.some((i) => i.name.trim() && i.qty > 0);
    add(!listed, 2, 'property.inventory', 'Agrega al menos un artículo al inventario, o marca "Sin muebles".');
    const quantities = [...Object.values(c.property.inventory), ...c.property.additional_items.map((i) => i.qty)];
    add(quantities.some((q) => q > 99) || c.property.additional_items.length > 100, 2, 'property.inventory', 'Revisa las cantidades del inventario (máximo 99 por artículo).');
  }

  // 3. Arrendador
  const l = c.landlord;
  add(short(l.name, 4), 3, 'landlord.name', 'Escribe el nombre completo del arrendador.');
  add(!l.id_number_pending && !/^[A-Z0-9]{18}$/.test(l.id_number), 3, 'landlord.id_number', 'La clave de elector tiene 18 caracteres. Si no la tienes, marca la casilla para dejar el espacio.');
  add(!isEmail(l.email), 3, 'landlord.email', 'Escribe un correo válido. Ahí llega el contrato.');
  add(!/^\d{10}$/.test(l.phone), 3, 'landlord.phone', 'El teléfono tiene 10 dígitos.');
  add(short(l.address, 6), 3, 'landlord.address', 'Escribe el domicilio completo del arrendador.');

  // 4. Inquilino
  const t = c.tenant;
  if (!t.pending) {
    add(short(t.name, 4), 4, 'tenant.name', 'Escribe el nombre completo del inquilino.');
    add(!t.id_number_pending && !/^[A-Z0-9]{18}$/.test(t.id_number), 4, 'tenant.id_number', 'La clave de elector tiene 18 caracteres. Si no la tienes, marca la casilla para dejar el espacio.');
    add(!isEmail(t.email), 4, 'tenant.email', 'Escribe un correo válido.');
    add(!/^\d{10}$/.test(t.phone), 4, 'tenant.phone', 'El teléfono tiene 10 dígitos.');
  }

  // 5. Términos
  const m = c.terms;
  add(!money(m.monthly_rent), 5, 'terms.monthly_rent', 'Escribe la renta mensual en pesos (hasta 2 decimales).');
  add(!money(m.deposit_amount), 5, 'terms.deposit_amount', 'Escribe el depósito en pesos (hasta 2 decimales).');
  add(!intBetween(m.lease_duration_months, 1, 120), 5, 'terms.lease_duration_months', 'La duración va de 1 a 120 meses.');
  add(!isCalendarDate(m.lease_start_date), 5, 'terms.lease_start_date', 'Elige la fecha de inicio.');

  // 6. Condiciones
  // Las plantillas aprobadas solo contemplan transferencia (cláusula CUARTA).
  add(m.payment_method !== 'transferencia', 6, 'terms.payment_method', 'Por ahora el contrato solo contempla pago por transferencia.');
  if (!m.bank_details_pending) {
    const clabe = analyzeClabe(m.bank_clabe);
    add(clabe.rawClabe.length !== 18 || !clabe.isValidChecksum, 6, 'terms.bank_clabe', 'Escribe una CLABE válida de 18 dígitos, o marca la casilla para dejar el espacio.');
    add(short(m.bank_name, 2), 6, 'terms.bank_name', 'Escribe el nombre del banco.');
  }
  add(!intBetween(m.payment_day, 1, 31), 6, 'terms.payment_day', 'El día de pago va del 1 al 31.');
  add(!intBetween(m.late_penalty_percent, 0, 100), 6, 'terms.late_penalty_percent', 'La penalidad por retraso va de 0 a 100 %.');
  add(!intBetween(m.early_termination_penalty_months, 0, 24), 6, 'terms.early_termination_penalty_months', 'La penalidad por salida va de 0 a 24 meses.');
  const g = c.guarantor;
  if (g.includes) {
    add(short(g.name, 4), 6, 'guarantor.name', 'Escribe el nombre completo del fiador.');
    add(g.id_number !== '' && !/^[A-Z0-9]{18}$/.test(g.id_number), 6, 'guarantor.id_number', 'La clave de elector tiene 18 caracteres.');
  }
  add(c.additional_clauses.length > MAX_CLAUSES, 6, 'additional_clauses', `Las cláusulas adicionales no pueden pasar de ${MAX_CLAUSES} caracteres.`);

  // Tope de longitud para cualquier texto corto.
  const texts: [number, string, string][] = [
    ...Object.entries(a).map(([k, v]) => [2, `property.${k}`, v] as [number, string, string]),
    ...c.property.additional_items.map((i) => [2, 'property.inventory', i.name] as [number, string, string]),
    ...(['name', 'email', 'address'] as const).map((k) => [3, `landlord.${k}`, l[k]] as [number, string, string]),
    ...(['name', 'email', 'address'] as const).map((k) => [4, `tenant.${k}`, t[k]] as [number, string, string]),
    ...(['name', 'email', 'address'] as const).map((k) => [6, `guarantor.${k}`, g[k]] as [number, string, string]),
    [6, 'terms.bank_name', m.bank_name],
  ];
  for (const [step, field, value] of texts) add(value.length > MAX_TEXT, step, field, `Este dato no puede pasar de ${MAX_TEXT} caracteres.`);

  return issues;
}

// Avisos que no impiden pagar, pero conviene ver antes: lo que saldrá en blanco o se ve raro.
export function contractWarnings(c: ContractState): ContractIssue[] {
  const out: ContractIssue[] = [];
  const add = (cond: boolean, step: number, field: string, message: string) => {
    if (cond) out.push({ step, field, message });
  };
  add(c.landlord.id_number_pending, 3, 'landlord.id_number', 'La clave de elector del arrendador saldrá en blanco para llenarse a mano.');
  add(CURP_RE.test(c.landlord.id_number), 3, 'landlord.id_number', 'Lo que escribiste para el arrendador parece una CURP, no una clave de elector.');
  add(c.tenant.pending, 4, 'tenant.name', 'Los datos del inquilino saldrán en blanco para llenarse a mano.');
  add(!c.tenant.pending && c.tenant.id_number_pending, 4, 'tenant.id_number', 'La clave de elector del inquilino saldrá en blanco para llenarse a mano.');
  add(!c.tenant.pending && CURP_RE.test(c.tenant.id_number), 4, 'tenant.id_number', 'Lo que escribiste para el inquilino parece una CURP, no una clave de elector.');
  add(c.terms.bank_details_pending, 6, 'terms.bank_clabe', 'Los datos bancarios saldrán en blanco para llenarse a mano.');
  add(c.terms.payment_day > 28 && c.terms.payment_day <= 31, 6, 'terms.payment_day', `Elegiste el día ${c.terms.payment_day}: hay meses que no lo tienen.`);
  add(c.guarantor.includes && c.guarantor.id_number === '', 6, 'guarantor.id_number', 'El fiador no tiene clave de elector: ese renglón no aparecerá en su firma.');
  return out;
}

"use client";

// Los campos del contrato, agrupados. Los usan los dos generadores (por pasos y en una página):
// cambia el recorrido, no lo que se pregunta ni cómo se valida.
import { Briefcase, Building2, Home, Minus, Plus, Store, X } from "lucide-react";
import type { ContractState } from "@/lib/contract";
import { INVENTORY_ITEMS } from "@/lib/inventory";
import { cleanName, MAX_CLAUSES } from "@/lib/contractValidation";
import { useContractStore } from "@/store/useContractStore";
import { analyzeClabe } from "@/utils/clabeValidator";
import { ChoiceGroup, FieldError, FieldShell, inputClass, IntegerField, MoneyField, PendingCheckbox, TextField } from "./Field";
import { fieldId, useFieldError } from "./issues";

const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);
const ine = (v: string) => v.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 18);
// Al pegar un número con +52 se queda el teléfono, no la lada del país.
const phone = (v: string) => {
  const d = v.replace(/\D/g, "");
  return (d.length > 10 && d.startsWith("52") ? d.slice(2) : d).slice(0, 10);
};

function useUpdate<K extends "property" | "landlord" | "tenant" | "terms" | "guarantor">(section: K) {
  const update = useContractStore((s) => s.updateContract);
  return (patch: Partial<ContractState[K]>) => update(section, patch);
}

const TYPES = [
  { value: "casa", label: "Casa", icon: <Home className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden /> },
  { value: "departamento", label: "Departamento", icon: <Building2 className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden /> },
  { value: "local", label: "Local comercial", icon: <Store className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden /> },
  { value: "oficina", label: "Oficina", icon: <Briefcase className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden /> },
] as const;
export const PROPERTY_TYPE_LABELS: Record<string, string> = Object.fromEntries(TYPES.map((t) => [t.value, t.label]));

export function PropertyTypeField({ hideLegend }: { hideLegend?: boolean }) {
  const type = useContractStore((s) => s.contract.property.type);
  const update = useUpdate("property");
  return (
    <ChoiceGroup field="property.type" legend="Tipo de propiedad" hideLegend={hideLegend} options={[...TYPES]} value={type} onValue={(v) => update({ type: v })} />
  );
}

export function AddressFields() {
  const addr = useContractStore((s) => s.contract.property.address);
  const update = useUpdate("property");
  const set = (key: keyof typeof addr) => (v: string) => update({ address: { ...addr, [key]: v } });
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <TextField className="col-span-2" field="property.street" label="Calle" value={addr.street} onValue={set("street")} autoComplete="off" />
      <TextField field="property.ext_num" label="Núm. exterior" value={addr.ext_num} onValue={set("ext_num")} autoComplete="off" />
      <TextField field="property.int_num" label="Núm. interior" placeholder="Opcional" value={addr.int_num} onValue={set("int_num")} autoComplete="off" />
      <TextField className="col-span-2" field="property.neighborhood" label="Colonia" value={addr.neighborhood} onValue={set("neighborhood")} autoComplete="off" />
      <TextField className="col-span-2" field="property.municipality" label="Municipio" value={addr.municipality} onValue={set("municipality")} autoComplete="off" />
      <TextField
        className="col-span-2"
        field="property.zip_code"
        label="Código postal"
        inputMode="numeric"
        maxLength={5}
        value={addr.zip_code}
        onValue={(v) => set("zip_code")(digits(v, 5))}
        autoComplete="off"
      />
    </div>
  );
}

const stepButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-text-main hover:border-brand-primary disabled:opacity-40";

function Quantity({ name, qty, min, onQty }: { name: string; qty: number; min: number; onQty: (q: number) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" className={stepButton} disabled={qty <= min} onClick={() => onQty(qty - 1)} aria-label={`Quitar uno: ${name}`}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button type="button" className={stepButton} disabled={qty >= 99} onClick={() => onQty(qty + 1)} aria-label={`Agregar uno: ${name}`}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export const inventoryCount = (p: ContractState["property"]) =>
  Object.values(p.inventory).reduce((a, b) => a + b, 0) + p.additional_items.reduce((a, i) => a + (i.name.trim() ? i.qty : 0), 0);

export function FurnishedFields() {
  const property = useContractStore((s) => s.contract.property);
  const update = useUpdate("property");
  const error = useFieldError("property.inventory");
  const items = property.additional_items;
  const setItem = (id: string, patch: { name?: string; qty?: number }) =>
    update({ additional_items: items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  return (
    <div className="space-y-4">
      <ChoiceGroup
        field="property.furnished"
        legend="¿Se renta con muebles?"
        options={[
          { value: "no", label: "Sin muebles" },
          { value: "si", label: "Amueblado", detail: "Agrega el anexo de inventario" },
        ]}
        value={property.furnished ? "si" : "no"}
        onValue={(v) => update({ furnished: v === "si" })}
      />
      {property.furnished && (
        <div id={fieldId("property.inventory")} tabIndex={-1} className="rounded-lg border border-border-layout p-4 sm:p-5">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold">Inventario</h3>
            <span className="text-[13px] text-text-muted">{inventoryCount(property)} artículos</span>
          </div>
          <FieldError field="property.inventory" message={error} />
          <ul className="divide-y divide-border-layout">
            {INVENTORY_ITEMS.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <span className="text-sm">{item.label}</span>
                <Quantity
                  name={item.label}
                  min={0}
                  qty={property.inventory[item.id] || 0}
                  onQty={(q) => update({ inventory: { ...property.inventory, [item.id]: q } })}
                />
              </li>
            ))}
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-2">
                <input
                  type="text"
                  maxLength={60}
                  value={item.name}
                  placeholder="Ej. escritorio"
                  aria-label="Nombre del artículo"
                  className={`${inputClass()} min-w-36 flex-1`}
                  onChange={(e) => setItem(item.id, { name: e.target.value })}
                />
                <Quantity name={item.name || "artículo"} min={1} qty={item.qty} onQty={(q) => setItem(item.id, { qty: q })} />
                <button
                  type="button"
                  className={stepButton}
                  onClick={() => update({ additional_items: items.filter((i) => i.id !== item.id) })}
                  aria-label={`Eliminar ${item.name || "artículo"}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover"
            onClick={() => update({ additional_items: [...items, { id: crypto.randomUUID(), name: "", qty: 1 }] })}
          >
            <Plus className="h-4 w-4" /> Agregar otro artículo
          </button>
        </div>
      )}
    </div>
  );
}

export function PersonFields({ who }: { who: "landlord" | "tenant" }) {
  const person = useContractStore((s) => s.contract[who]);
  const update = useUpdate(who);
  const isLandlord = who === "landlord";
  // El autollenado del navegador trae los datos de quien llena: casi siempre el arrendador.
  const auto = (v: string) => (isLandlord ? v : "off");
  return (
    <div className="space-y-5">
      <TextField
        field={`${who}.name`}
        label="Nombre completo"
        hint="Como aparece en su INE."
        value={person.name}
        onValue={(v) => update({ name: cleanName(v) })}
        autoComplete={auto("name")}
        autoCapitalize="words"
        maxLength={200}
      />
      <div>
        <TextField
          field={`${who}.id_number`}
          label="Clave de elector"
          hint="18 caracteres, al frente de la INE. No es la CURP."
          value={person.id_number}
          onValue={(v) => update({ id_number: ine(v) })}
          disabled={person.id_number_pending}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputClassName="font-mono"
        />
        <PendingCheckbox checked={person.id_number_pending} onChange={(v) => update({ id_number_pending: v })}>
          No la tengo. Dejar el espacio para llenarlo antes de la firma.
        </PendingCheckbox>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          field={`${who}.email`}
          label="Correo"
          type="email"
          hint={isLandlord ? "Aquí llega el contrato." : "También recibirá el contrato."}
          value={person.email}
          onValue={(v) => update({ email: v })}
          autoComplete={auto("email")}
          maxLength={200}
        />
        <TextField
          field={`${who}.phone`}
          label="Teléfono"
          type="tel"
          hint="10 dígitos."
          value={person.phone}
          onValue={(v) => update({ phone: phone(v) })}
          autoComplete={auto("tel-national")}
        />
      </div>
      {isLandlord ? (
        <TextField
          field="landlord.address"
          label="Domicilio"
          hint="Calle, número, colonia, municipio, estado y C.P. Se usa para notificaciones."
          value={person.address}
          onValue={(v) => update({ address: v })}
          autoComplete="street-address"
          maxLength={200}
        />
      ) : (
        <p className="text-sm text-text-muted">Su domicilio en el contrato será el inmueble que renta.</p>
      )}
    </div>
  );
}

export function TenantStatusField({ hideLegend, value, onValue }: { hideLegend?: boolean; value: "con" | "sin" | null; onValue?: () => void }) {
  const update = useUpdate("tenant");
  return (
    <ChoiceGroup
      field="tenant.pending"
      legend="¿Ya tienes inquilino?"
      hideLegend={hideLegend}
      options={[
        { value: "con", label: "Sí, tengo sus datos" },
        { value: "sin", label: "Todavía no", detail: "Su espacio sale en blanco" },
      ]}
      value={value}
      onValue={(v) => {
        // No se borra lo ya escrito: si se arrepiente, sigue ahí. El servidor lo descarta si queda pendiente.
        update({ pending: v === "sin" });
        onValue?.();
      }}
    />
  );
}

const DURATIONS = [6, 12, 24];

export function RentFields() {
  const terms = useContractStore((s) => s.contract.terms);
  const update = useUpdate("terms");
  const months = DURATIONS.includes(terms.lease_duration_months) ? DURATIONS : [...DURATIONS, terms.lease_duration_months].sort((a, b) => a - b);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <MoneyField field="terms.monthly_rent" label="Renta mensual" value={terms.monthly_rent} onValue={(v) => update({ monthly_rent: v })} />
      <div>
        <MoneyField field="terms.deposit_amount" label="Depósito en garantía" value={terms.deposit_amount} onValue={(v) => update({ deposit_amount: v })} />
        {terms.monthly_rent > 0 && terms.deposit_amount !== terms.monthly_rent && (
          <button
            type="button"
            className="mt-1 min-h-11 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover"
            onClick={() => update({ deposit_amount: terms.monthly_rent })}
          >
            Usar un mes de renta
          </button>
        )}
      </div>
      <FieldShell field="terms.lease_start_date" label="Fecha de inicio">
        {({ error, ...a11y }) => (
          <input {...a11y} type="date" className={inputClass(error)} value={terms.lease_start_date} onChange={(e) => update({ lease_start_date: e.target.value })} />
        )}
      </FieldShell>
      <FieldShell field="terms.lease_duration_months" label="Duración">
        {({ error, ...a11y }) => (
          <select {...a11y} className={inputClass(error)} value={terms.lease_duration_months} onChange={(e) => update({ lease_duration_months: Number(e.target.value) })}>
            {months.map((m) => (
              <option key={m} value={m}>
                {m} meses
              </option>
            ))}
          </select>
        )}
      </FieldShell>
    </div>
  );
}

export function PaymentFields() {
  const terms = useContractStore((s) => s.contract.terms);
  const update = useUpdate("terms");
  const clabe = analyzeClabe(terms.bank_clabe);
  const pending = terms.bank_details_pending;
  return (
    <div className="space-y-5">
      <div>
        <div className="grid gap-5 sm:grid-cols-5">
          <TextField
            className="sm:col-span-3"
            field="terms.bank_clabe"
            label="CLABE donde se paga la renta"
            hint="18 dígitos."
            inputMode="numeric"
            autoComplete="off"
            disabled={pending}
            value={clabe.formattedClabe}
            inputClassName="font-mono"
            onValue={(v) => {
              const raw = digits(v, 18);
              const a = analyzeClabe(raw);
              const known = a.bankName && a.bankName !== "No identificado";
              update({
                bank_clabe: raw,
                is_valid_clabe: raw.length === 18 && a.isValidChecksum,
                // CLABE de un banco fuera del catálogo: se borra el nombre anterior para no dejar el de otro banco.
                ...(known ? { bank_name: a.bankName } : raw.slice(0, 3) !== terms.bank_clabe.slice(0, 3) && terms.bank_clabe ? { bank_name: "" } : {}),
              });
            }}
          />
          <TextField
            className="sm:col-span-2"
            field="terms.bank_name"
            label="Banco"
            hint="Se llena solo con la CLABE."
            disabled={pending}
            value={terms.bank_name}
            onValue={(v) => update({ bank_name: v })}
            autoComplete="off"
            maxLength={60}
          />
        </div>
        <PendingCheckbox checked={pending} onChange={(v) => update({ bank_details_pending: v })}>
          No la tengo. Dejar el espacio para llenarlo antes de la firma.
        </PendingCheckbox>
      </div>
      <p className="text-sm text-text-muted">El contrato contempla el pago de la renta por transferencia bancaria.</p>
      <div className="grid gap-5 sm:grid-cols-3">
        <IntegerField field="terms.payment_day" label="Día de pago" hint="De cada mes." value={terms.payment_day} onValue={(v) => update({ payment_day: v })} />
        <IntegerField
          field="terms.late_penalty_percent"
          label="Pena por retraso"
          hint="Mensual, sobre lo que se deba."
          suffix="%"
          value={terms.late_penalty_percent}
          onValue={(v) => update({ late_penalty_percent: v })}
        />
        <IntegerField
          field="terms.early_termination_penalty_months"
          label="Pena por salida"
          hint="Meses de renta por irse antes."
          suffix="meses"
          value={terms.early_termination_penalty_months}
          onValue={(v) => update({ early_termination_penalty_months: v })}
        />
      </div>
    </div>
  );
}

export function GuarantorFields({ hideLegend }: { hideLegend?: boolean }) {
  const g = useContractStore((s) => s.contract.guarantor);
  const update = useUpdate("guarantor");
  return (
    <div className="space-y-5">
      <ChoiceGroup
        field="guarantor.includes"
        legend="¿Lleva fiador?"
        hideLegend={hideLegend}
        options={[
          { value: "no", label: "Sin fiador" },
          { value: "si", label: "Con fiador" },
        ]}
        value={g.includes ? "si" : "no"}
        onValue={(v) => update({ includes: v === "si" })}
      />
      {g.includes && (
        <>
          <TextField field="guarantor.name" label="Nombre completo del fiador" value={g.name} onValue={(v) => update({ name: cleanName(v) })} autoComplete="off" maxLength={200} />
          <TextField
            field="guarantor.id_number"
            label="Clave de elector del fiador"
            optional
            value={g.id_number}
            onValue={(v) => update({ id_number: ine(v) })}
            autoComplete="off"
            spellCheck={false}
            inputClassName="font-mono"
          />
        </>
      )}
    </div>
  );
}

export function ClausesField() {
  const value = useContractStore((s) => s.contract.additional_clauses);
  const update = useContractStore((s) => s.updateContract);
  return (
    <FieldShell
      field="additional_clauses"
      label="Condiciones adicionales"
      optional
      hint="Se copian tal cual al contrato. Renters no las revisa: si tienes dudas, consulta a tu abogado."
    >
      {({ error, ...a11y }) => (
        <textarea
          {...a11y}
          rows={4}
          maxLength={MAX_CLAUSES}
          className={`${inputClass(error)} h-auto py-3`}
          placeholder="Ej. No se admiten mascotas."
          value={value}
          onChange={(e) => update("additional_clauses", e.target.value)}
        />
      )}
    </FieldShell>
  );
}

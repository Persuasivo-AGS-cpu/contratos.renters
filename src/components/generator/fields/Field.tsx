"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import clsx from "clsx";
import { fieldId, useFieldError, useTouched } from "./issues";

export const inputClass = (error?: string) =>
  clsx(
    "w-full h-12 px-3.5 rounded-lg border bg-white text-base md:text-sm text-text-main placeholder:text-slate-400",
    "focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed",
    error ? "border-red-600 focus:ring-red-600/30" : "border-slate-300 focus:border-brand-primary focus:ring-brand-primary/30"
  );

export function FieldError({ field, message }: { field: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${fieldId(field)}-error`} role="alert" className="mt-1.5 text-[13px] text-red-700">
      {message}
    </p>
  );
}

// Etiqueta + control + ayuda + error, ya conectados para lectores de pantalla.
export function FieldShell({
  field,
  label,
  hint,
  optional,
  className,
  children,
}: {
  field: string;
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; onBlur: () => void; error?: string }) => ReactNode;
}) {
  const id = fieldId(field);
  const error = useFieldError(field);
  const touch = useTouched((s) => s.touch);
  const describedBy = [error && `${id}-error`, hint && `${id}-ayuda`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={clsx("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text-main">
        {label}
        {optional && <span className="font-normal text-text-muted"> (opcional)</span>}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy, onBlur: () => touch(field), error })}
      {hint && (
        <p id={`${id}-ayuda`} className="mt-1.5 text-[13px] text-text-muted">
          {hint}
        </p>
      )}
      <FieldError field={field} message={error} />
    </div>
  );
}

type TextFieldProps = {
  field: string;
  label: string;
  value: string;
  onValue: (v: string) => void;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  suffix?: string;
  inputClassName?: string;
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "autoComplete" | "maxLength" | "placeholder" | "disabled" | "autoCapitalize" | "spellCheck"
>;

export function TextField({ field, label, value, onValue, hint, optional, className, suffix, inputClassName, ...input }: TextFieldProps) {
  return (
    <FieldShell field={field} label={label} hint={hint} optional={optional} className={className}>
      {({ error, ...a11y }) => (
        <div className="relative">
          <input
            {...input}
            {...a11y}
            value={value}
            onChange={(e) => onValue(e.target.value)}
            className={clsx(inputClass(error), suffix && "pr-16", inputClassName)}
          />
          {suffix && (
            <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-text-muted">
              {suffix}
            </span>
          )}
        </div>
      )}
    </FieldShell>
  );
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// Entero. Se puede borrar por completo: antes, borrar el día de pago lo regresaba a 5 y teclear
// "15" dejaba 515.
export function IntegerField({ value, onValue, ...props }: Omit<TextFieldProps, "value" | "onValue"> & { value: number; onValue: (v: number) => void }) {
  return (
    <TextField
      {...props}
      inputMode="numeric"
      autoComplete="off"
      maxLength={3}
      value={isNumber(value) ? String(value) : ""}
      onValue={(v) => {
        const digits = v.replace(/\D/g, "");
        onValue(digits ? Number(digits) : NaN);
      }}
    />
  );
}

// Pesos. Mientras se escribe se respeta el texto; al salir se muestra con separador de miles.
export function MoneyField({ value, onValue, ...props }: Omit<TextFieldProps, "value" | "onValue" | "suffix"> & { value: number; onValue: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted = isNumber(value) && value > 0 ? value.toLocaleString("es-MX", { maximumFractionDigits: 2 }) : "";
  return (
    <div className={props.className} onBlur={() => setDraft(null)}>
      <TextField
        {...props}
        className={undefined}
        inputMode="decimal"
        autoComplete="off"
        maxLength={14}
        suffix="MXN"
        value={draft ?? formatted}
        onValue={(v) => {
          const text = v.replace(/[^\d.,]/g, "");
          setDraft(text);
          onValue(Number(text.replace(/,/g, "")) || 0);
        }}
      />
    </div>
  );
}

export function PendingCheckbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text-muted">
      <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

// Opciones excluyentes como tarjetas. Son radios reales: se recorren con flechas y se anuncian.
export function ChoiceGroup<T extends string>({
  field,
  legend,
  options,
  value,
  onValue,
  columns = 2,
  hideLegend,
}: {
  field: string;
  legend: string;
  options: { value: T; label: string; detail?: string; icon?: ReactNode }[];
  value: T | "" | null;
  onValue: (v: T) => void;
  columns?: 1 | 2;
  hideLegend?: boolean;
}) {
  const error = useFieldError(field);
  return (
    <fieldset aria-describedby={error ? `${fieldId(field)}-error` : undefined}>
      <legend className={hideLegend ? "sr-only" : "mb-2 text-sm font-semibold text-text-main"}>{legend}</legend>
      <div className={clsx("grid gap-3", columns === 2 && "min-[360px]:grid-cols-2")}>
        {options.map((o, i) => (
          <label
            key={o.value}
            className={clsx(
              "flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors",
              "has-focus-visible:ring-2 has-focus-visible:ring-brand-primary/40",
              value === o.value
                ? "border-brand-primary bg-brand-primary/5 text-brand-primary-hover"
                : clsx("bg-white text-text-main hover:border-brand-primary", error ? "border-red-600" : "border-slate-300")
            )}
          >
            <input
              id={i === 0 ? fieldId(field) : undefined}
              type="radio"
              name={field}
              value={o.value}
              checked={value === o.value}
              onChange={() => onValue(o.value)}
              className="h-4 w-4 shrink-0 accent-brand-primary"
            />
            {o.icon}
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{o.label}</span>
              {o.detail && <span className="block text-[13px] text-text-muted">{o.detail}</span>}
            </span>
          </label>
        ))}
      </div>
      <FieldError field={field} message={error} />
    </fieldset>
  );
}

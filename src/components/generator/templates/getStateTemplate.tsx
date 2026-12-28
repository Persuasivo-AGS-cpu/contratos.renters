import type { ComponentType } from "react";
import { NuevoLeonTemplate } from "./NuevoLeonTemplate";
import { JaliscoTemplate } from "./JaliscoTemplate";
import { QueretaroTemplate } from "./QueretaroTemplate";
import { MeridaTemplate } from "./MeridaTemplate";
import { SanLuisPotosiTemplate } from "./SanLuisPotosiTemplate";
import { CoahuilaTemplate } from "./CoahuilaTemplate";
import { getLegalStateName } from "@/lib/states";
import { CURRENT_TEMPLATE_VERSION } from "@/lib/contract";
import type { TemplateProps } from "./types";

// Plantillas aprobadas por versión y estado. Para publicar un texto nuevo se agrega una
// versión; la anterior NO se borra ni se edita, porque la usan los contratos ya vendidos.
const TEMPLATES: Record<string, Record<string, ComponentType<TemplateProps>>> = {
  v1: {
    'nuevo-leon': NuevoLeonTemplate,
    jalisco: JaliscoTemplate,
    queretaro: QueretaroTemplate,
    merida: MeridaTemplate,
    'san-luis-potosi': SanLuisPotosiTemplate,
    coahuila: CoahuilaTemplate,
  },
};

// Contratos anteriores a la columna de versión: todos salieron con v1.
const LEGACY_VERSION = 'v1';

// Estricta a propósito: sin plantilla para ese estado devuelve null. Nunca se sustituye por la
// de otro estado (antes cualquier estado desconocido imprimía la de Nuevo León).
export function getStateTemplate(state: string, version: string = LEGACY_VERSION): ComponentType<TemplateProps> | null {
  const byState = Object.hasOwn(TEMPLATES, version) ? TEMPLATES[version] : null;
  return byState && Object.hasOwn(byState, state) ? byState[state] : null;
}

// Vista previa antes de pagar: mientras no se elige estado se enseña un ejemplo.
export function getPreviewTemplate(state: string): ComponentType<TemplateProps> {
  return getStateTemplate(state, CURRENT_TEMPLATE_VERSION) ?? NuevoLeonTemplate;
}

export function getStateName(state: string): string {
  return getLegalStateName(state).toUpperCase();
}

import type { ContractState } from '@/lib/contract';

export type TemplateProps = {
  // El contrato siempre llega como dato explícito. Antes las plantillas leían el borrador
  // guardado en el navegador, y abrir un contrato pagado lo mezclaba con ese borrador.
  contract: ContractState;
  preview?: boolean;
};

"use client";

import { useEffect, type ReactNode } from "react";

interface Props {
  folio: string;
  // true cuando renderiza Chromium headless en /api/pdf — sin print() automático
  pdfMode?: boolean;
  children: ReactNode;
}

// Solo la barra y la impresión. El documento llega ya renderizado del servidor y no pasa por el
// borrador del navegador: antes, abrir un contrato pagado sobrescribía el que estabas llenando.
export default function ImprimirClient({ folio, pdfMode = false, children }: Props) {
  useEffect(() => {
    if (pdfMode) return;
    const timer = setTimeout(() => window.print(), 600);
    return () => clearTimeout(timer);
  }, [pdfMode]);

  return (
    <main id="print-area" data-folio={folio} className="bg-white min-h-screen p-8 max-w-4xl mx-auto print:p-0 print:m-0">
      <div className="mb-4 print:hidden flex items-center justify-between">
        <span className="text-xs font-mono text-gray-600 uppercase tracking-wider">Folio: {folio}</span>
        <button
          onClick={() => window.print()}
          className="px-4 min-h-11 bg-brand-primary text-white text-sm font-bold rounded-lg hover:bg-brand-primary-hover transition-colors"
        >
          Descargar / Imprimir PDF
        </button>
      </div>
      {children}
    </main>
  );
}

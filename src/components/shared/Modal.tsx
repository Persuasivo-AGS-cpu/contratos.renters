"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

// <dialog> nativo: atrapa el foco, cierra con Escape y devuelve el foco al botón que lo abrió.
export function Modal({
  open,
  onClose,
  title,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="modal-titulo"
      className={`m-auto w-[calc(100%-2rem)] ${wide ? "max-w-3xl" : "max-w-md"} max-h-[90dvh] overflow-y-auto rounded-xl bg-white p-0 text-text-main shadow-xl backdrop:bg-slate-900/50`}
    >
      {open && (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border-layout bg-white py-2 pl-5 pr-2">
            <h2 id="modal-titulo" className="font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-lg text-text-muted hover:text-text-main">
              <X className="h-5 w-5" />
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}

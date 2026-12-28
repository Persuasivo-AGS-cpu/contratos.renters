"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Phone } from "@/components/shared/Phone";
import { PRECIO } from "@/lib/compra";
import { STATES } from "@/lib/states";

// Solo estados con plantilla: los demás se anuncian más abajo como "Próximamente".
const HERO_STATES = Object.entries(STATES).filter(([, s]) => s.available);

export function HeroSection() {
  const [state, setState] = useState("");
  return (
    <section id="resumen" className="w-full border-b border-border-layout bg-white px-6 pb-16 pt-[8.5rem] lg:pb-20">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-16 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h1 className="max-w-[14ch] text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Contratos de arrendamiento por estado
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            Llena los datos, revisa cómo queda y descárgalo en PDF para firmar. Basado en el Código Civil de tu estado.
          </p>
          <div className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="estado-inicio" className="mb-1.5 block text-sm font-semibold">
                ¿Dónde está la propiedad?
              </label>
              {/* Lista nativa: teclado, lector de pantalla y selector del celular sin código propio. */}
              <select
                id="estado-inicio"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="h-14 w-full rounded-lg border border-slate-300 bg-white px-4 text-base focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">Elige tu estado</option>
                {HERO_STATES.map(([id, s]) => (
                  <option key={id} value={id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <Link
              href={state ? `/contrato?estado=${state}` : "/contrato"}
              className="inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-brand-primary px-7 text-base font-semibold text-white transition-colors hover:bg-brand-primary-hover"
            >
              Generar contrato <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>
          <p className="mt-5 text-slate-600">
            <strong className="text-slate-900">${PRECIO} MXN por contrato</strong>, IVA incluido. Revisas tus datos antes de pagar.
          </p>
        </div>
        <div className="hidden justify-center lg:flex">
          <div className="w-full max-w-[280px]">
            <Phone>
              <Image src="/images/como-funciona/paso-3.png" alt="Revisión de un contrato de ejemplo antes de pagar" width={390} height={844} className="h-full w-full object-cover object-top" sizes="280px" priority />
            </Phone>
          </div>
        </div>
      </div>
    </section>
  );
}

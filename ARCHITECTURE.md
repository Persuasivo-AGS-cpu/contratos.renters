# Arquitectura

Next.js 16 (App Router) en Vercel · Supabase (solo desde el servidor) · Stripe Checkout · Resend · Chromium para el PDF.

```
/contrato ── proxy: 50/50 ──► A: ContractEngine (pasos)     ┐ mismos campos: generator/fields
                         └──► B: ContratoBEngine (una página)┘ mismas reglas: lib/contractValidation
      │ borrador en el navegador (store/useContractStore)
      ▼
POST /api/checkout  limpiar → validar → ¿repetido? → sesión Stripe → fila "pending"
      ▼
Stripe ──webhook──► /api/webhook  "pending"→"paid" (una sola vez) → correos → Meta CAPI
      ▼
/success ─► POST /api/download (session_id → token) ─► /api/pdf?token
                                                         └ Chromium abre /imprimir?token y verifica el folio
```

## Decisiones
- **Una sola definición del contrato** (`lib/contract.ts`): tipo, valores iniciales, limpieza. Sin React, para usarla en servidor y pruebas.
- **El servidor no confía en el navegador**: mismas reglas en ambos lados; la del checkout es la que cuenta.
- **Las plantillas reciben el contrato por parámetro.** No leen el store.
- **La fila se guarda antes de entregar la URL de pago**: nunca hay cobro sin contrato.
- **El navegador nunca recibe las cláusulas QUINTA en adelante sin pago.**

## Límites conocidos
- `lib/rateLimit.ts` vive en memoria: el límite es por instancia de Vercel.
- La base se comparte con otro producto (portal). No tocar sus tablas.
- Vercel Hobby: máximo 2 crons; se usa 1.

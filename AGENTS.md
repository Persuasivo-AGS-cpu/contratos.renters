<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Mapa del proyecto

Antes de explorar el código, lee `PROJECT_MAP.md` en la raíz — resume stack,
arquitectura, rutas API, Supabase, env vars, convenciones y trabajo en progreso.
Ahorra re-explorar el proyecto desde cero.

# Reglas que no se rompen

- **Texto legal:** no editar las plantillas sin aprobación escrita del abogado. Antes de tocarlas, lee `CONTRACT_GENERATION.md`.
- **Precio, datos de clientes, migraciones en producción y push a `main`** (despliega con Stripe real): solo con autorización explícita.
- Datos inventados en pruebas y capturas; nunca nombres, correos, INE, CLABE ni tokens en registros.
- Una regla nueva del contrato va en `src/lib/contractValidation.ts`, no en una pantalla.
- Antes de terminar: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`.

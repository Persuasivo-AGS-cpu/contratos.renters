# Pruebas

| Comando | Qué cubre |
|---|---|
| `npm run typecheck` · `npm run lint` | Tipos y estilo |
| `npm test` | Reglas, cantidades en letra, y el texto legal completo de los 6 estados contra su referencia |
| `npm run test:e2e` | Compila y recorre el sitio: ambas variantes en escritorio y celular, pago, PDF, panel, accesos |

`test:e2e` necesita Playwright con Chromium (`npm install --no-save playwright && npx playwright install chromium`).
`SKIP_BUILD=1` reutiliza la compilación anterior.

- Nada sale a internet: `mock-backend.cjs` hace de Supabase, Stripe y Resend, y `redirect-services.cjs` bloquea lo demás.
- Datos inventados, en `tests/fixtures.mjs`. **Nunca** copiar contratos reales.
- Las capturas de la home se rehacen con `tests/e2e/product-shots.mjs`.

## No cubierto
Stripe, Supabase y Resend reales · Safari · equipos físicos · validez jurídica del texto.

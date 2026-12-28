# Seguridad

Reportes: por la página de contacto del sitio. No incluir datos de contratos reales.

| Activo | Protección |
|---|---|
| Contratos en Supabase | RLS activo, sin permisos para `anon`/`authenticated`; solo la clave de servicio, solo en el servidor |
| Contrato pagado | Token UUID con vencimiento de 90 días y solo si `status = paid` |
| Sesión de pago | Se quita de la URL antes de cargar GA4 y Meta; `/api/download` limitado y con vencimiento |
| Panel `/admin` | Basic Auth en tiempo constante, 10 fallos por IP cada 10 min; cada acción vuelve a verificar |
| Webhook | Firma de Stripe; el cambio a "paid" es condicional, así que repetirlo no duplica correos |
| Cron | `CRON_SECRET`; sin él, cerrado |
| API | Origen permitido, límites por IP, cuerpo máximo de 60 KB en checkout |
| Navegador | CSP sin `unsafe-eval` en producción, `object-src 'none'`, `frame-ancestors 'none'`, HSTS |

## Riesgos aceptados
- La CSP permite `'unsafe-inline'` en scripts: lo necesitan GA4 y Pixel tal como se cargan.
- Basic Auth no tiene segundo factor ni usuarios individuales.
- El límite por IP es por instancia.

## Reglas
- Nunca registrar nombres, correos, INE, CLABE ni tokens. El folio basta.
- Pruebas activas solo contra el entorno simulado (`npm run test:e2e`), nunca contra producción.
- Claves solo en Vercel. `.env*` está en `.gitignore`.

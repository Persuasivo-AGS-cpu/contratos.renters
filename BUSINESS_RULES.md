# Reglas de negocio

| Regla | Valor | Dónde |
|---|---|---|
| Precio | $499 MXN, IVA incluido, pago único | `lib/stripe.ts` (cobra), `lib/compra.ts` (muestra); una prueba exige que coincidan |
| Estados a la venta | NL, Jalisco, Querétaro, Mérida (Yucatán), SLP, Coahuila | `lib/states.ts` |
| Corrección gratis | 24 horas | `lib/compra.ts` |
| Vigencia del enlace | 90 días; se renueva en `/reenviar-enlace` | `lib/token.ts` |
| Folio | `CÓDIGO-AÑO-DDMM-n`, hora de México | `lib/stripe.ts` |
| Mismo contrato en 30 min | Se reutiliza el pago; si ya se pagó, se rechaza | `api/checkout` |
| Forma de pago de la renta | Solo transferencia | Cláusula CUARTA |
| Póliza jurídica | Solo se ofrece en Nuevo León | `/success` |

## Datos obligatorios
Estado, tipo y dirección (C.P. de 5 dígitos) · arrendador: nombre, clave de elector, correo, teléfono, domicilio ·
inquilino: lo mismo sin domicilio · renta, depósito, inicio, duración · CLABE válida y banco · día de pago 1–31 · penas.
- **Se pueden dejar en blanco:** claves de elector, datos bancarios y el inquilino completo.
- **Con fiador:** su nombre. **Amueblado:** al menos un artículo.

Las reglas exactas están en `lib/contractValidation.ts`.

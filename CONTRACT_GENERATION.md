# Cómo se genera un contrato

1. El generador guarda un borrador (`ContractState`).
2. `/api/checkout` lo limpia (`sanitizeContract`), lo valida (`contractIssues`) y guarda ese resultado en `contract_data`, con `template_version`.
3. Tras el pago, `/imprimir` toma `contract_data` y la plantilla de ese **estado y versión**.
4. `/api/pdf` abre `/imprimir`, comprueba que el folio coincida e imprime.

## Reglas
- Sin plantilla para un estado y versión **no hay documento**. Nunca se usa otra.
- Lo marcado como pendiente sale como línea en blanco.
- Los nombres del inventario en pantalla son los del Anexo A (`lib/inventory.ts`).

## Cambiar texto legal
Solo con aprobación escrita del abogado. **No editar una plantilla publicada:** la usan contratos vendidos.
1. Copiar las plantillas a una versión nueva y registrarla en `getStateTemplate.tsx`.
2. Cambiar `CURRENT_TEMPLATE_VERSION` en `lib/contract.ts`.
3. Agregar los textos de referencia de esa versión en `tests/unit/golden`; los de `v1` se quedan igual.
4. Anotar quién aprobó y cuándo en `CHANGELOG.md`.

Si `templates.test.mjs` falla sin que hayas querido cambiar el texto, el error es real: no regeneres la referencia.

## Agregar un estado
Plantilla aprobada → registro en `getStateTemplate.tsx` → `available: true` en `lib/states.ts` → estado en `tests/fixtures.mjs`.

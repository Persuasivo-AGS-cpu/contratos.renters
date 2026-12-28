# Diseño

Fondo blanco, un solo azul, grises. La jerarquía la dan el tamaño y el espacio, no cajas ni insignias.

| Uso | Token | Valor |
|---|---|---|
| Acción, selección, enlaces | `brand-primary` | #2563EB |
| Al pasar o presionar | `brand-primary-hover` | #1D4ED8 |
| Fondo secundario | `surface-subtle` | gris muy claro |
| Texto / secundario | `text-main` / `text-muted` | |
| Bordes / borde de campo | `border-layout` / `slate-300` | |
| Error | `red-700`, siempre con texto | |

- Usar el token, nunca el hexadecimal.
- Esquinas: `rounded-lg`. Botones principales de 48 px de alto; nada táctil por debajo de 44 px.
- Un botón azul por pantalla. Su texto dice qué pasa: "Continuar al pago".
- Sin degradados, emojis, resplandores ni insignias decorativas.
- Logotipo: solo los archivos existentes. No redibujar ni generar con IA.

## Componentes
- Campos: `generator/fields/Field.tsx`. Etiqueta, ayuda y error ya conectados. No crear `<input>` sueltos.
- Diálogos: `shared/Modal.tsx`.
- El error aparece al salir del campo o al intentar avanzar, y dice cómo corregirlo.
- Los botones no se apagan: si falta algo, llevan al dato que falta.

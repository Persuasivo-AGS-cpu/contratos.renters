// Lo que se promete al cliente antes de pagar. Cada valor debe ser cierto hoy:
// compra.test.mjs compara la vigencia con la real del enlace.
export const ENLACE_VIGENCIA_DIAS = 90;
export const CORRECCION_GRATIS_HORAS = 24;
export const SOPORTE_RESPUESTA = 'menos de 1 día';
// Precio que se muestra. El que se cobra está en PLAN_PRICES (lib/stripe.ts); la prueba verifica que coincidan.
export const PRECIO = 499;

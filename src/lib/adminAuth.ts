import { createHash, timingSafeEqual } from 'node:crypto';

// Compara resúmenes de largo fijo en tiempo constante: el tiempo de respuesta no revela
// cuántos caracteres acertó quien intenta adivinar.
export function safeEqual(a: string, b: string): boolean {
  const digest = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(digest(a), digest(b));
}

// Verificación de Basic Auth. La usan el proxy (que protege /admin/*) y las Server Actions,
// que re-verifican por su cuenta: un cambio de matcher en el proxy no debe abrir mutaciones.
export function isAdminAuthorized(authHeader: string | null): boolean {
  if (!authHeader?.startsWith('Basic ')) return false;
  const user = process.env.ADMIN_USER;
  const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) return false;
  const decoded = Buffer.from(authHeader.slice(6), 'base64').toString();
  // Solo el primer ":" separa usuario y contraseña; la contraseña puede contener más.
  const i = decoded.indexOf(':');
  if (i < 0) return false;
  const userOk = safeEqual(decoded.slice(0, i), user);
  const passOk = safeEqual(decoded.slice(i + 1), pass);
  return userOk && passOk;
}

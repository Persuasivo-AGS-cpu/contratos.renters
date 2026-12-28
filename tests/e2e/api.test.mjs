import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { APP, basic, checkout, config, insert, newIp, pay, post, reset, sessionFrom, state } from './helpers.mjs';
import { completo, contrato } from '../fixtures.mjs';
import { sanitizeContract } from '../../src/lib/contract.ts';

beforeEach(reset);
const ADMIN = basic('admin:clave:de:prueba');
const paid = async (c = contrato()) => {
  const { url } = await (await checkout(c)).json();
  const id = sessionFrom(url);
  assert.equal((await pay(id)).status, 200);
  return { id, row: (await state()).db.contratos.find((r) => r.stripe_session_id === id) };
};

test('checkout: guarda el contrato limpio antes de cobrar y no manda datos personales a Stripe', async () => {
  const res = await checkout({ ...contrato(), basura: 'x', status: 'paid' });
  assert.equal(res.status, 200);
  const { db, sessions } = await state();
  assert.equal(db.contratos.length, 1);
  const [row] = db.contratos;
  assert.equal(row.status, 'pending');
  assert.equal(row.contract_data.template_version, 'v1');
  assert.ok(!('basura' in row.contract_data));
  const enviado = JSON.stringify(sessions[0].raw);
  for (const dato of ['Ana Prueba', 'Ejemplo Núñez', 'inquilino@example.com', 'Ficticia']) assert.ok(!enviado.includes(dato), dato);
  assert.equal(sessions[0].amount_total, 49900);
});

test('checkout: rechaza contratos inválidos sin crear nada', async () => {
  for (const [nombre, c] of Object.entries({
    'estado sin plantilla': contrato({ state: 'cdmx' }),
    'día 515': contrato({ terms: { payment_day: 515 } }),
    efectivo: contrato({ terms: { payment_method: 'efectivo' } }),
    'clabe mala': contrato({ terms: { bank_clabe: '1'.repeat(18) } }),
    'fiador vacío': contrato({ guarantor: { includes: true } }),
    vacío: {},
  })) {
    const res = await checkout(c);
    assert.equal(res.status, 400, nombre);
    assert.ok((await res.json()).issues.length > 0, nombre);
  }
  assert.equal((await post('/api/checkout', '{mal')).status, 400);
  assert.equal((await post('/api/checkout', { contract: contrato(), plan: 'constructor' })).status, 400);
  assert.equal((await post('/api/checkout', { contract: { x: 'a'.repeat(70000) }, plan: 'basico' })).status, 413);
  const { db, sessions } = await state();
  assert.equal(db.contratos.length + sessions.length, 0);
});

test('checkout: el mismo contrato reutiliza la sesión; ya pagado, no se vuelve a cobrar', async () => {
  const a = await (await checkout()).json();
  const b = await (await checkout()).json();
  assert.equal(a.url, b.url);
  assert.equal((await state()).db.contratos.length, 1);
  const otro = await (await checkout(contrato({ terms: { monthly_rent: 16000 } }))).json();
  assert.notEqual(otro.url, a.url);
  await pay(sessionFrom(a.url));
  assert.equal((await checkout()).status, 409);
});

test('checkout: si el folio choca prueba el siguiente y anula la sesión huérfana', async () => {
  await config({ failInserts: 2 });
  assert.equal((await checkout()).status, 200);
  const { db, sessions } = await state();
  assert.equal(db.contratos.length, 1);
  assert.deepEqual(sessions.map((s) => s.status), ['expired', 'expired', 'open']);
});

test('checkout: 5 intentos por IP', async () => {
  const headers = { 'x-forwarded-for': newIp() };
  for (let i = 0; i < 5; i++) assert.equal((await checkout({}, headers)).status, 400);
  assert.equal((await checkout({}, headers)).status, 429);
});

test('webhook: firma falsa, pago y reintento de Stripe', async () => {
  const { url } = await (await checkout()).json();
  const id = sessionFrom(url);
  assert.equal((await pay(id, { secret: 'whsec_otro' })).status, 400);
  assert.equal((await state()).db.contratos[0].status, 'pending');
  await pay(id);
  await pay(id);
  const { db, emails } = await state();
  assert.equal(db.contratos[0].status, 'paid');
  const destinos = emails.flatMap((e) => [e.to].flat());
  assert.equal(destinos.filter((e) => e === 'arrendador@example.com').length, 1, 'un solo correo aunque Stripe repita');
  assert.equal(destinos.filter((e) => e === 'inquilino@example.com').length, 1);
});

test('entrega: sin pagar no hay enlace ni PDF; el enlace vence', async () => {
  const { url } = await (await checkout()).json();
  const id = sessionFrom(url);
  assert.equal((await post('/api/download', { session_id: id })).status, 402);
  const [row] = (await state()).db.contratos;
  assert.ok([403, 404, 410].includes((await fetch(`${APP}/api/pdf?token=${row.pdf_token}`)).status));
  await pay(id);
  assert.equal((await post('/api/download', { session_id: id })).status, 200);
  for (const s of ['x', '', null, { a: 1 }, "cs_test_' or 1=1"]) assert.equal((await post('/api/download', { session_id: s })).status, 400);

  await reset();
  const viejo = new Date(Date.now() - 200 * 864e5).toISOString();
  await insert('contratos', { ...row, status: 'paid', paid_at: viejo, pdf_token_issued_at: viejo });
  assert.equal((await post('/api/download', { session_id: id })).status, 410);
  assert.ok([403, 404, 410].includes((await fetch(`${APP}/api/pdf?token=${row.pdf_token}`)).status));
});

test('PDF: es un PDF, con nombre por folio', { timeout: 60000 }, async () => {
  const { row } = await paid(completo('jalisco'));
  const res = await fetch(`${APP}/api/pdf?token=${row.pdf_token}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /pdf/);
  assert.match(res.headers.get('content-disposition'), new RegExp(row.folio));
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  if (process.env.PDF_OUT) (await import('node:fs')).writeFileSync(process.env.PDF_OUT, buf);
});

test('impresión: un contrato sin plantilla da error, nunca el texto de otro estado', async () => {
  await insert('contratos', { id: '1', folio: 'X-1', status: 'paid', paid_at: new Date().toISOString(), pdf_token: 'b7a1b8f0-0000-4000-8000-000000000001', contract_data: { ...sanitizeContract(contrato()), state: 'cdmx' } });
  const html = await (await fetch(`${APP}/imprimir?token=b7a1b8f0-0000-4000-8000-000000000001`)).text();
  assert.doesNotMatch(html, /PRIMERA\.|Ana Prueba Müller<\/span>, A QUIEN/);
});

test('correo caído: el pago queda registrado y se avisa', async () => {
  const { url } = await (await checkout()).json();
  await config({ failEmails: true });
  assert.equal((await pay(sessionFrom(url))).status, 200);
  assert.equal((await state()).db.contratos[0].status, 'paid');
});

test('panel: contraseña, límite de intentos y origen', async () => {
  assert.equal((await fetch(`${APP}/admin`)).status, 401);
  const from = { 'x-forwarded-for': newIp() };
  assert.equal((await fetch(`${APP}/admin`, { headers: { ...ADMIN, ...from } })).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await fetch(`${APP}/admin`, { headers: { ...basic('admin:mala'), ...from } })).status, 401);
  assert.equal((await fetch(`${APP}/admin`, { headers: { ...basic('admin:mala'), ...from } })).status, 429);
  assert.equal((await post('/api/checkout', {}, { origin: 'https://malicioso.example' })).status, 403);
});

test('cron: pide secreto y no molesta a quien ya pagó', async () => {
  assert.equal((await fetch(`${APP}/api/cron/recover-pending`)).status, 401);
  const hace = (h) => new Date(Date.now() - h * 36e5).toISOString();
  const fila = (id, x) => ({ id, folio: id, estado: 'jalisco', status: 'pending', recovery_email_sent: false, recovery_sent_at: null, paid_at: null, ...x });
  await insert('contratos', fila('A1', { arrendador_email: 'pago@example.com', arrendador_nombre: 'A', created_at: hace(30) }));
  await insert('contratos', fila('A2', { arrendador_email: 'pago@example.com', status: 'paid', created_at: hace(29), paid_at: hace(29) }));
  await insert('contratos', fila('B1', { arrendador_email: 'dos@example.com', arrendador_nombre: 'B', created_at: hace(31) }));
  await insert('contratos', fila('B2', { arrendador_email: 'dos@example.com', arrendador_nombre: 'B', created_at: hace(30) }));
  const res = await fetch(`${APP}/api/cron/recover-pending`, { headers: { authorization: 'Bearer cron-de-prueba' } });
  assert.equal(res.status, 200);
  assert.deepEqual((await state()).emails.flatMap((e) => [e.to].flat()), ['dos@example.com']);
});

test('cabeceras de seguridad y páginas retiradas', async () => {
  const res = await fetch(APP);
  const csp = res.headers.get('content-security-policy');
  for (const d of ["object-src 'none'", "base-uri 'self'", "form-action 'self'", 'frame-ancestors']) assert.ok(csp.includes(d), d);
  assert.equal((await fetch(`${APP}/sandbox`)).status, 404);
});

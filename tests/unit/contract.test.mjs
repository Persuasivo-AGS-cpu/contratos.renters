import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeContract, stableStringify, withDefaults } from '../../src/lib/contract.ts';
import { cleanName, contractIssues, contractWarnings, isCalendarDate } from '../../src/lib/contractValidation.ts';
import { formatCurrencyText } from '../../src/utils/numberToWords.ts';
import { isAdminAuthorized } from '../../src/lib/adminAuth.ts';
import { checkRateLimit } from '../../src/lib/rateLimit.ts';
import { PRECIO } from '../../src/lib/compra.ts';
import { completo, contrato, ESTADOS } from '../fixtures.mjs';

const campos = (cambios) => contractIssues(sanitizeContract(contrato(cambios))).map((i) => i.field);

test('los contratos de prueba son válidos en los 6 estados', () => {
  for (const e of ESTADOS) {
    assert.deepEqual(contractIssues(sanitizeContract(contrato({ state: e }))), []);
    assert.deepEqual(contractIssues(sanitizeContract(completo(e))), []);
  }
});

test('un contrato vacío señala cada dato que falta, no truena', () => {
  const issues = contractIssues(sanitizeContract({}));
  for (const paso of [1, 2, 3, 4, 5, 6]) assert.ok(issues.some((i) => i.step === paso), `paso ${paso}`);
  for (const basura of [null, 5, 'x', [], { terms: null, property: 3, tenant: 'x' }]) assert.ok(contractIssues(sanitizeContract(basura)).length > 0);
});

test('rechaza lo que antes se podía pagar', () => {
  assert.deepEqual(campos({ state: 'cdmx' }), ['state']);
  assert.deepEqual(campos({ terms: { payment_day: 515 } }), ['terms.payment_day']);
  assert.deepEqual(campos({ terms: { payment_day: 0 } }), ['terms.payment_day']);
  assert.deepEqual(campos({ terms: { payment_method: 'efectivo' } }), ['terms.payment_method']);
  assert.deepEqual(campos({ terms: { bank_clabe: '072580000000000001' } }), ['terms.bank_clabe']);
  assert.deepEqual(campos({ terms: { bank_clabe: '' } }), ['terms.bank_clabe']);
  assert.deepEqual(campos({ terms: { lease_start_date: '2027-02-30' } }), ['terms.lease_start_date']);
  assert.deepEqual(campos({ terms: { monthly_rent: -1 } }), ['terms.monthly_rent']);
  assert.deepEqual(campos({ terms: { monthly_rent: 1500.555 } }), ['terms.monthly_rent']);
  assert.deepEqual(campos({ guarantor: { includes: true, name: '' } }), ['guarantor.name']);
  assert.deepEqual(campos({ property: { furnished: true } }), ['property.inventory']);
  assert.deepEqual(campos({ property: { address: { zip_code: '640' } } }), ['property.zip_code']);
});

test('lo marcado como pendiente no bloquea, pero avisa', () => {
  const c = sanitizeContract(contrato({ landlord: { id_number_pending: true }, tenant: { pending: true }, terms: { bank_details_pending: true } }));
  assert.deepEqual(contractIssues(c), []);
  assert.deepEqual(contractWarnings(c).map((w) => w.field), ['landlord.id_number', 'tenant.name', 'terms.bank_clabe']);
  assert.equal(c.tenant.name, '');
  assert.equal(c.terms.bank_clabe, '');
});

test('avisa si pegan la CURP en lugar de la clave de elector', () => {
  const c = sanitizeContract(contrato({ landlord: { id_number: 'PEGA800101MNLRRN09' } }));
  assert.match(contractWarnings(c)[0].message, /CURP/);
});

test('sanitizeContract descarta lo desconocido y no confía en el navegador', () => {
  const c = sanitizeContract({ ...contrato(), status: 'paid', hack: 1, template_version: 'v0', property: { ...contrato().property, address: { ...contrato().property.address, state: 'Jalisco' } } });
  assert.equal(c.status, 'pending');
  assert.equal(c.template_version, 'v1');
  assert.equal(c.property.address.state, 'Nuevo León');
  assert.ok(!('hack' in c));
  assert.equal(sanitizeContract(contrato({ landlord: { name: 'Ana\u202E\u200B  Prueba\n' } })).landlord.name, 'Ana Prueba');
});

test('limpiar dos veces da lo mismo, y el orden de las claves no importa', () => {
  const c = sanitizeContract(completo('coahuila'));
  assert.deepEqual(sanitizeContract(c), c);
  const alReves = Object.fromEntries(Object.entries(c).reverse());
  assert.equal(stableStringify(alReves), stableStringify(c));
  assert.notEqual(stableStringify(sanitizeContract(contrato({ terms: { monthly_rent: 1 } }))), stableStringify(sanitizeContract(contrato())));
});

test('un borrador viejo se completa sin perder lo que traía', () => {
  const c = withDefaults({ landlord: { name: 'Ana' }, terms: { payment_day: 9 } });
  assert.equal(c.landlord.name, 'Ana');
  assert.equal(c.terms.payment_day, 9);
  assert.equal(c.terms.lease_duration_months, 12);
});

test('nombres reales completos', () => {
  for (const n of ['Jürgen Müller', "O'Connor Núñez", 'María-José Ávila', 'François Peña']) assert.equal(cleanName(n), n);
  assert.equal(cleanName('Ana 123 <b>'), 'Ana  b');
});

test('fechas de calendario', () => {
  assert.ok(isCalendarDate('2028-02-29'));
  for (const f of ['2027-02-29', '2027-13-01', '15/01/2027', '', '1999-01-01']) assert.ok(!isCalendarDate(f), f);
});

test('cantidades en letra', () => {
  for (const [n, t] of [
    [15000, 'QUINCE MIL PESOS 00/100 M.N.'],
    [1500.5, 'MIL QUINIENTOS PESOS 50/100 M.N.'],
    [21000, /^VEINTI(ÚN|UN) MIL PESOS/],
    [1000000, /MILL[OÓ]N DE PESOS 00\/100/],
    [2000000, 'DOS MILLONES DE PESOS 00/100 M.N.'],
    [2500000, 'DOS MILLONES QUINIENTOS MIL PESOS 00/100 M.N.'],
    [1500.999, 'MIL QUINIENTOS UN PESOS 00/100 M.N.'],
  ]) {
    const r = formatCurrencyText(n);
    if (t instanceof RegExp) assert.match(r, t); else assert.equal(r, t);
  }
});

test('panel: usuario y contraseña exactos, con ":" en la contraseña', () => {
  process.env.ADMIN_USER = 'admin';
  process.env.ADMIN_PASSWORD = 'clave:con:puntos';
  const basic = (s) => `Basic ${Buffer.from(s).toString('base64')}`;
  assert.ok(isAdminAuthorized(basic('admin:clave:con:puntos')));
  for (const s of ['admin:clave', 'admin:', 'admin', ':clave:con:puntos', 'admin:clave:con:puntos ']) assert.ok(!isAdminAuthorized(basic(s)), s);
  for (const h of [null, '', 'Bearer x', 'Basic']) assert.ok(!isAdminAuthorized(h));
  delete process.env.ADMIN_PASSWORD;
  assert.ok(!isAdminAuthorized(basic('admin:')), 'sin contraseña configurada nadie entra');
});

test('límite de solicitudes por IP y por ruta', () => {
  for (let i = 0; i < 3; i++) assert.ok(checkRateLimit('t', '1.1.1.1', 3, 1000));
  assert.ok(!checkRateLimit('t', '1.1.1.1', 3, 1000));
  assert.ok(checkRateLimit('t', '2.2.2.2', 3, 1000));
  assert.ok(checkRateLimit('otra', '1.1.1.1', 3, 1000));
});

test('el precio que se muestra es el que se cobra', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_sintetico';
  const { PLAN_PRICES } = await import('../../src/lib/stripe.ts');
  assert.equal(PLAN_PRICES.basico, PRECIO * 100);
});

import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { APP, basic, checkout, chromium, pay, reset, sessionFrom, state } from './helpers.mjs';
import { contrato } from '../fixtures.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());
beforeEach(reset);

const CLABE = contrato().terms.bank_clabe;
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

async function open(variant, options = {}) {
  const context = await browser.newContext(options);
  await context.addCookies([{ name: 'ab_variant', value: variant, url: APP }]);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.route('**/__stripe/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe simulado</h1>' }));
  return page;
}
const llenar = {
  propiedad: async (p) => {
    await p.getByLabel('Casa', { exact: true }).check();
    await p.getByLabel('Calle', { exact: true }).fill('Calle Ficticia');
    await p.getByLabel('Núm. exterior').fill('100');
    await p.getByLabel('Colonia').fill('Centro de Prueba');
    await p.getByLabel('Municipio').fill('Municipio Ejemplo');
    await p.getByLabel('Código postal').fill('64000');
  },
  persona: async (p, scope, nombre, correo) => {
    await scope.getByLabel('Nombre completo', { exact: true }).fill(nombre);
    await scope.getByLabel('Clave de elector', { exact: true }).fill('PRBANA80010119M100');
    await scope.getByLabel('Correo', { exact: true }).fill(correo);
    await scope.getByLabel('Teléfono', { exact: true }).fill('+52 81 0000 0001');
  },
  renta: async (p) => {
    await p.getByLabel('Renta mensual').fill('15,000');
    await p.getByRole('button', { name: 'Usar un mes de renta' }).click();
    await p.getByLabel('Fecha de inicio').fill('2027-01-15');
  },
  banco: async (p) => {
    await p.getByLabel('CLABE donde se paga la renta').fill(CLABE);
    await p.getByLabel('Día de pago').fill('15');
  },
};
const siguiente = (p) => p.getByRole('button', { name: 'Siguiente' }).click();

async function recorrerA(page) {
  await page.goto(`${APP}/contrato`);
  await page.getByLabel('Nuevo León').check();
  await page.getByRole('heading', { name: 'La propiedad', level: 1 }).waitFor();
  await llenar.propiedad(page);
  await siguiente(page);
  await llenar.persona(page, page, 'Ana Müller', 'arrendador@example.com');
  await page.getByLabel('Domicilio').fill('Av. Inventada 1, Centro, 64000');
  await siguiente(page);
  await llenar.persona(page, page, 'Luis Núñez', 'inquilino@example.com');
  await siguiente(page);
  await llenar.renta(page);
  await siguiente(page);
  await llenar.banco(page);
  await siguiente(page);
  await page.getByRole('heading', { name: 'Revisa tu contrato' }).waitFor();
}
async function recorrerB(page) {
  await page.goto(`${APP}/contrato`);
  await page.getByLabel('Nuevo León').check();
  await llenar.propiedad(page);
  const arrendador = page.locator('#seccion-arrendador');
  await llenar.persona(page, arrendador, 'Ana Müller', 'arrendador@example.com');
  await arrendador.getByLabel('Domicilio').fill('Av. Inventada 1, Centro, 64000');
  await llenar.persona(page, page.locator('#seccion-inquilino'), 'Luis Núñez', 'inquilino@example.com');
  await llenar.renta(page);
  await llenar.banco(page);
}
const sinDesborde = async (page) =>
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desborde horizontal');
const sinEtiqueta = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('input,select,textarea,button')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && !(el.labels?.length || el.getAttribute('aria-label') || el.textContent.trim());
    }).map((el) => el.outerHTML.slice(0, 120))
  );

for (const [nombre, opciones] of [['escritorio', { viewport: { width: 1440, height: 900 } }], ['celular', MOVIL]]) {
  for (const [variante, recorrer] of [['a', recorrerA], ['b', recorrerB]]) {
    test(`variante ${variante} en ${nombre}: del estado al PDF`, { timeout: 60000 }, async () => {
      const page = await open(variante, opciones);
      await recorrer(page);
      await sinDesborde(page);
      assert.deepEqual(await sinEtiqueta(page), []);
      await page.getByRole('button', { name: variante === 'a' ? 'Continuar al pago' : /^Pagar \$499/ }).last().click();
      const dialogo = page.getByRole('dialog');
      await dialogo.getByRole('button', { name: /Pagar/ }).click();
      await page.waitForURL('**/__stripe/**');

      const id = sessionFrom(page.url());
      const { db } = await state();
      const c = db.contratos[0].contract_data;
      assert.equal(c.terms.payment_day, 15);
      assert.equal(c.terms.monthly_rent, 15000);
      assert.equal(c.terms.deposit_amount, 15000);
      assert.equal(c.terms.bank_name, 'Banorte');
      assert.equal(c.landlord.name, 'Ana Müller');
      assert.equal(c.landlord.phone, '8100000001');
      assert.equal(db.contratos[0].variant, variante);

      await pay(id);
      const pedidos = [];
      page.on('request', (r) => pedidos.push(r.url()));
      await page.goto(`${APP}/success?session_id=${id}`);
      await page.getByRole('heading', { name: 'Tu contrato está listo' }).waitFor();
      assert.equal(new URL(page.url()).search, '', 'la sesión de pago sale de la URL');
      const enlace = await page.getByRole('link', { name: 'Descargar PDF' }).getAttribute('href');
      assert.match(enlace, /^\/api\/pdf\?token=[0-9a-f-]{36}$/);
      // El borrador se limpia y se puede partir del mismo contrato para otro inquilino.
      await page.getByRole('button', { name: 'Hacer otro contrato' }).click();
      await page.waitForURL('**/contrato');
      const borrador = await page.evaluate(() => JSON.parse(localStorage.getItem('renters-contract-storage')).state.contract);
      assert.equal(borrador.landlord.name, 'Ana Müller');
      assert.equal(borrador.tenant.name, '');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });
  }
}

test('borrador: sobrevive a recargar y las claves no quedan en localStorage', async () => {
  const page = await open('a');
  await recorrerA(page);
  await page.reload();
  await page.getByTestId('borrador').waitFor();
  await page.getByRole('heading', { name: 'Revisa tu contrato' }).waitFor();
  await page.getByRole('button', { name: 'Continuar al pago' }).waitFor(); // sigue completo: INE y CLABE incluidas
  const guardado = await page.evaluate(() => localStorage.getItem('renters-contract-storage'));
  assert.ok(!guardado.includes('PRBANA80010119M100') && !guardado.includes(CLABE));
  await page.getByRole('button', { name: 'Empezar de nuevo' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await page.getByRole('heading', { name: '¿En qué estado está la propiedad?' }).waitFor();
  await page.context().close();
});

test('estado: elegirlo y pulsar "Siguiente" enseguida avanza un solo paso', async () => {
  const p = await open('a');
  await p.goto(`${APP}/contrato`);
  await p.getByLabel('Nuevo León').check();
  await siguiente(p);
  await p.waitForTimeout(600); // más que la espera del avance automático
  assert.equal(await p.locator('h1').innerText(), 'La propiedad');
  await p.context().close();
});

test('errores: "Siguiente" explica qué falta y lleva al primer dato', async () => {
  const page = await open('a', MOVIL);
  await page.goto(`${APP}/contrato?estado=jalisco`);
  await page.getByRole('heading', { name: 'La propiedad' }).waitFor();
  await siguiente(page);
  assert.equal(await page.getByRole('alert').filter({ hasText: 'Escribe la calle.' }).count(), 1);
  await page.waitForFunction(() => document.activeElement.id === 'campo-property-type', null, { timeout: 3000 });
  await llenar.propiedad(page);
  assert.equal(await page.getByText('Escribe la calle.').count(), 0);
  await page.context().close();
});

test('revisión: enumera lo que falta y cada aviso lleva a su campo', async () => {
  const page = await open('b', MOVIL);
  await page.goto(`${APP}/contrato?estado=jalisco`);
  await page.getByTestId('faltantes').getByRole('button', { name: /CLABE/ }).click();
  await page.waitForFunction(() => document.activeElement.id === 'campo-terms-bank_clabe', null, { timeout: 3000 });
  await page.context().close();
});

test('contrato pagado: abrirlo no toca el borrador de quien lo abre', async () => {
  const { url } = await (await checkout(contrato({ landlord: { name: 'Otra Persona Ficticia' } }))).json();
  await pay(sessionFrom(url));
  const [row] = (await state()).db.contratos;
  const page = await open('a');
  await page.goto(`${APP}/contrato?estado=jalisco`);
  await llenar.propiedad(page);
  const antes = await page.evaluate(() => JSON.parse(localStorage.getItem('renters-contract-storage')).state);
  await page.goto(`${APP}/imprimir?token=${row.pdf_token}&pdf=1`);
  await page.getByText('Otra Persona Ficticia').first().waitFor();
  const despues = await page.evaluate(() => JSON.parse(localStorage.getItem('renters-contract-storage')).state);
  assert.deepEqual(despues, antes);
  await page.context().close();
});

test('panel: abre sin errores y rechaza una corrección inválida', async () => {
  const { url } = await (await checkout()).json();
  await pay(sessionFrom(url));
  const [row] = (await state()).db.contratos;
  const page = await open('a', { extraHTTPHeaders: { ...basic('admin:clave:de:prueba') } });
  await page.goto(`${APP}/admin`);
  assert.deepEqual(page.errors, []);
  await page.goto(`${APP}/admin/contratos/${row.id}`);
  await page.locator('[name=monthly_rent]').fill('0');
  await page.getByRole('button', { name: /Guardar/ }).click();
  await page.getByRole('alert').filter({ hasText: 'No se guardó' }).waitFor();
  assert.equal((await state()).db.contratos[0].contract_data.terms.monthly_rent, 15000);
  await page.context().close();
});

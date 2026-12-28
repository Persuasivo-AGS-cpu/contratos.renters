// Rehace las 4 capturas del generador que enseña la home, con datos inventados.
// Con el sitio de pruebas arriba:  node --import ./tests/setup.mjs tests/e2e/product-shots.mjs
import { APP, chromium } from './helpers.mjs';
import { contrato } from '../fixtures.mjs';

const browser = await chromium.launch();
const c = contrato();
for (const [n, step] of [[1, 1], [2, 3], [3, 7], [4, 7]]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 });
  await context.addCookies([{ name: 'ab_variant', value: 'a', url: APP }]);
  const page = await context.newPage();
  if (n > 1)
    await page.addInitScript(([contract, currentStep]) => {
      localStorage.setItem('renters-contract-storage', JSON.stringify({ state: { contract, currentStep }, version: 0 }));
      const { landlord, tenant, terms } = contract;
      sessionStorage.setItem('renters-contract-storage', JSON.stringify({ landlord: landlord.id_number, tenant: tenant.id_number, bank_clabe: terms.bank_clabe, is_valid_clabe: true }));
    }, [c, step]);
  await page.goto(`${APP}/contrato`, { waitUntil: 'networkidle' });
  if (n > 1) await page.getByTestId('borrador').getByRole('button', { name: 'Continuar' }).click();
  if (n === 4) await page.getByRole('button', { name: 'Continuar al pago' }).click();
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `public/images/como-funciona/paso-${n}.png` });
  await context.close();
}
await browser.close();

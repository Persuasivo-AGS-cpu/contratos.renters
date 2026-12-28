// El texto legal es de los abogados: cualquier cambio en lo que se imprime tiene que notarse aquí.
// Si un cambio está APROBADO POR ESCRITO, se crea una versión nueva de la plantilla y se regeneran
// los textos de referencia con:  UPDATE_GOLDEN=1 npm test   (ver CONTRACT_GENERATION.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getStateTemplate } from '../../src/components/generator/templates/getStateTemplate.tsx';
import { sanitizeContract } from '../../src/lib/contract.ts';
import { getLegalStateName, STATES } from '../../src/lib/states.ts';
import { completo, contrato, ESTADOS } from '../fixtures.mjs';

const texto = (c, preview = false) =>
  renderToStaticMarkup(createElement(getStateTemplate(c.state), { contract: sanitizeContract(c), preview }))
    .replace(/<\/(p|div|h\d|li|tr|td|th)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\u00a0/g, ' ')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n') + '\n';

for (const estado of ESTADOS) {
  for (const [caso, datos] of [['completo', completo(estado)], ['minimo', contrato({ state: estado })]]) {
    test(`texto legal intacto: ${estado} (${caso})`, () => {
      const archivo = new URL(`./golden/${estado}-${caso}.txt`, import.meta.url);
      const actual = texto(datos);
      if (process.env.UPDATE_GOLDEN || !existsSync(archivo)) {
        assert.ok(process.env.UPDATE_GOLDEN, `falta ${archivo.pathname}`);
        writeFileSync(archivo, actual);
      }
      assert.equal(actual, readFileSync(archivo, 'utf8'));
    });
  }

  test(`${estado}: todos los datos llegan al documento y ninguno queda sin resolver`, () => {
    const t = texto(completo(estado));
    for (const dato of ['Ana Prueba Müller', "Luis O'Ejemplo Núñez", 'Marta Aval Ficticia', 'Calle Ficticia 100 Int. 2B', '64000', '15000', 'QUINCE MIL PESOS 00/100 M.N.', 'Escritorio', 'No se admiten mascotas.', getLegalStateName(estado)]) {
      assert.ok(t.includes(dato), `falta "${dato}"`);
    }
    assert.doesNotMatch(t, /undefined|NaN|\[object|\[ESTADO/);
  });

  test(`${estado}: no menciona el Código Civil de otro estado`, () => {
    const propio = getLegalStateName(estado);
    const t = texto(contrato({ state: estado }));
    for (const s of Object.values(STATES)) {
      if (s.legalName !== propio) assert.doesNotMatch(t, new RegExp(`(estado de|Código Civil[^.]{0,40}) ${s.legalName}`, 'i'));
    }
  });

  test(`${estado}: la vista previa no entrega las cláusulas de pago`, () => {
    const t = texto(completo(estado), true);
    assert.match(t, /CUARTA/);
    assert.doesNotMatch(t, /QUINTA|NOVENA|ANEXO|No se admiten mascotas/);
  });

  test(`${estado}: lo marcado como pendiente sale en blanco`, () => {
    const t = texto(contrato({ state: estado, tenant: { pending: true }, terms: { bank_details_pending: true } }));
    assert.doesNotMatch(t, /Ejemplo Núñez|EJMLUI|0725/);
    assert.match(t, /_{10,}/);
  });
}

test('sin plantilla propia no hay contrato: nunca se usa la de otro estado', () => {
  for (const s of ['cdmx', 'edomex', '', 'toString', 'constructor']) assert.equal(getStateTemplate(s), null);
  assert.equal(getStateTemplate('jalisco', 'v99'), null);
});

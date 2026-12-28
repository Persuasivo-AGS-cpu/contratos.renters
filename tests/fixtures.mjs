// Datos inventados. Nunca copiar aquí contratos reales.
import { INITIAL_CONTRACT } from '../src/lib/contract.ts';

export const contrato = (cambios = {}) => {
  const base = structuredClone(INITIAL_CONTRACT);
  Object.assign(base, {
    state: 'nuevo-leon',
    property: {
      ...base.property,
      address: { street: 'Calle Ficticia', ext_num: '100', int_num: '2B', neighborhood: 'Centro de Prueba', municipality: 'Municipio Ejemplo', zip_code: '64000', state: 'Nuevo León' },
      type: 'casa',
    },
    landlord: { ...base.landlord, name: 'Ana Prueba Müller', id_number: 'PRBANA80010119M100', email: 'arrendador@example.com', phone: '8100000001', address: 'Av. Inventada 1, Centro de Prueba, 64000' },
    tenant: { ...base.tenant, name: "Luis O'Ejemplo Núñez", id_number: 'EJMLUI85020219H200', email: 'inquilino@example.com', phone: '8100000002' },
    terms: { ...base.terms, monthly_rent: 15000, deposit_amount: 15000, lease_start_date: '2027-01-15', bank_name: 'Banorte', bank_clabe: '072580000000000000', is_valid_clabe: true },
  });
  // Dígito verificador correcto para la CLABE inventada.
  const pesos = [3, 7, 1];
  const c = '07258000000000000';
  const suma = [...c].reduce((a, d, i) => a + ((Number(d) * pesos[i % 3]) % 10), 0);
  base.terms.bank_clabe = c + ((10 - (suma % 10)) % 10);
  const mezclar = (a, b) => {
    for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) ? mezclar(a[k] ?? {}, v) : v;
    return a;
  };
  return mezclar(base, cambios);
};

export const ESTADOS = ['nuevo-leon', 'jalisco', 'queretaro', 'merida', 'san-luis-potosi', 'coahuila'];

// Contrato con todo lo opcional: fiador, muebles y cláusulas adicionales.
export const completo = (state) =>
  contrato({
    state,
    property: { furnished: true, inventory: { sofas: 2, climas: 1 }, additional_items: [{ id: 'x', name: 'Escritorio', qty: 1 }] },
    guarantor: { includes: true, name: 'Marta Aval Ficticia', id_number: 'AVLMAR70030319M300' },
    additional_clauses: 'No se admiten mascotas.',
  });

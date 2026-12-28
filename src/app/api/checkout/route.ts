import { NextRequest, NextResponse } from 'next/server';
import { stripe, PLAN_PRICES, PLAN_NAMES, generateFolio, getFolioPrefix } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { getAppUrl } from '@/lib/appUrl';
import { sanitizeAttribution, cleanString } from '@/lib/attribution';
import { sanitizeContract, stableStringify, type ContractState } from '@/lib/contract';
import { contractIssues } from '@/lib/contractValidation';
import { getStateName } from '@/lib/states';

// Máx 5 sesiones de checkout por IP por 10 minutos
const RATE_LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY_CHARS = 60_000;
// Un contrato idéntico dentro de esta ventana es el mismo intento, no otra compra.
const DUPLICATE_WINDOW_MS = 30 * 60 * 1000;
const MAX_FOLIO_ATTEMPTS = 6;

const fail = (error: string, status: number, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });

// Regresar de Stripe y volver a pagar, un doble clic o una segunda pestaña creaban otra sesión
// pagable del mismo contrato: el cliente podía pagar dos veces. Se reutiliza la que ya existe.
async function findSameContract(contract: ContractState): Promise<{ url: string } | 'paid' | null> {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const { data, error } = await supabaseAdmin
    .from('contratos')
    .select('status, stripe_session_id, contract_data')
    .eq('arrendador_email', contract.landlord.email)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;

  const wanted = stableStringify(contract);
  const same = (data ?? []).filter((r) => stableStringify(r.contract_data) === wanted);
  if (same.some((r) => r.status === 'paid')) return 'paid';
  for (const row of same) {
    if (row.status !== 'pending' || !row.stripe_session_id) continue;
    const session = await stripe.checkout.sessions.retrieve(row.stripe_session_id);
    if (session.status === 'complete') return 'paid'; // pagado; el webhook viene en camino
    if (session.status === 'open' && session.url) return { url: session.url };
  }
  return null;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit('checkout', ip, RATE_LIMIT, WINDOW_MS)) {
    return fail('Demasiadas solicitudes. Intenta en unos minutos.', 429);
  }

  let body: { contract?: unknown; plan?: unknown; variant?: unknown; attribution?: unknown; meta?: { fbp?: unknown; fbc?: unknown } };
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_CHARS) return fail('El contrato es demasiado grande.', 413);
    body = JSON.parse(raw);
  } catch {
    return fail('Datos inválidos', 400);
  }
  if (!body?.contract || typeof body.contract !== 'object' || typeof body.plan !== 'string') {
    return fail('Datos incompletos', 400);
  }

  const plan = body.plan;
  const amount = Object.hasOwn(PLAN_PRICES, plan) ? PLAN_PRICES[plan] : 0;
  if (!amount) return fail('Plan inválido', 400);

  const contract = sanitizeContract(body.contract);
  const issues = contractIssues(contract);
  if (issues.length > 0) {
    return fail(`Revisa estos datos: ${issues.map((i) => i.message).join(' ')}`, 400, { issues });
  }

  const attribution = sanitizeAttribution(body.attribution);
  // Solo sirve para enviar el Purchase a Meta; se borra a los 90 días.
  const clientContext = {
    ip,
    ua: cleanString(req.headers.get('user-agent')),
    fbp: cleanString(body.meta?.fbp),
    fbc: cleanString(body.meta?.fbc),
  };

  try {
    const existing = await findSameContract(contract);
    if (existing === 'paid') {
      return fail('Este contrato ya está pagado. Revisa tu correo o pide el enlace de nuevo en contratos.renters.mx/reenviar-enlace.', 409);
    }
    if (existing) return NextResponse.json({ url: existing.url });

    const appUrl = getAppUrl();

    // Folio legible: CÓDIGO-AÑO-DDMM-secuencia (ej. COAH-2026-1807-1 = primer
    // contrato de Coahuila ese día). La secuencia parte del conteo del día; si otro
    // checkout simultáneo gana el folio, UNIQUE lo rechaza y se prueba el siguiente.
    const folioPrefix = getFolioPrefix(contract.state);
    const { count, error: countError } = await supabaseAdmin
      .from('contratos')
      .select('id', { count: 'exact', head: true })
      .like('folio', `${folioPrefix}-%`);
    if (countError) throw countError;

    for (let attempt = 1; attempt <= MAX_FOLIO_ATTEMPTS; attempt++) {
      const folio = generateFolio(contract.state, (count ?? 0) + attempt);
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'mxn',
              // Sin nombres de las partes: a Stripe solo va lo que necesita para cobrar.
              product_data: { name: PLAN_NAMES[plan], description: `Folio: ${folio} — ${getStateName(contract.state)}` },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${appUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/contrato?cancelled=1`,
        customer_email: contract.landlord.email,
        metadata: {
          folio,
          estado: contract.state,
          plan,
          arrendador_email: contract.landlord.email,
          ...(attribution ?? {}),
        },
      });

      // El contrato se guarda ANTES de entregar la URL de pago: nunca se cobra algo sin fila local.
      const { error: insertError } = await supabaseAdmin.from('contratos').insert({
        folio,
        estado: contract.state,
        variant: body.variant === 'a' || body.variant === 'b' ? body.variant : null,
        tipo_propiedad: contract.property.type,
        arrendador_nombre: contract.landlord.name,
        arrendador_email: contract.landlord.email,
        inquilino_nombre: contract.tenant.name || null,
        inquilino_email: contract.tenant.email || null,
        monto_renta: contract.terms.monthly_rent,
        deposito: contract.terms.deposit_amount,
        duracion_meses: contract.terms.lease_duration_months,
        stripe_session_id: session.id,
        contract_data: contract,
        status: 'pending',
        attribution,
        client_context: clientContext,
      });
      if (!insertError) return NextResponse.json({ url: session.url });

      // Sin fila, esa sesión no debe poder pagarse.
      await stripe.checkout.sessions.expire(session.id).catch((e) => console.error('[checkout] no se pudo expirar la sesión:', e));
      if (insertError.code !== '23505') throw insertError;
    }
    throw new Error(`Sin folio libre tras ${MAX_FOLIO_ATTEMPTS} intentos (${folioPrefix})`);
  } catch (err) {
    console.error('[checkout]', err);
    return fail('No pudimos iniciar el pago. No se hizo ningún cargo. Intenta de nuevo.', 500);
  }
}

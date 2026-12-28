import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isTokenFresh, tokenCutoff, tokenFreshFilter } from '@/lib/token';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { getAppUrl } from '@/lib/appUrl';

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');

  if (!token) {
    return NextResponse.json({ error: 'Token requerido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('contratos')
    .select('folio')
    .eq('pdf_token', token)
    .eq('status', 'paid')
    .or(tokenFreshFilter(tokenCutoff()))
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Acceso denegado o contrato no encontrado' }, { status: 403 });
  }

  // Redirigir a página de impresión con token verificado
  const appUrl = getAppUrl();
  const res = NextResponse.redirect(`${appUrl}/imprimir?token=${token}&folio=${data.folio}`);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// La página de éxito pregunta cada 2 s hasta que el webhook confirma el pago (máx. 30 veces).
const RATE_LIMIT = 90;
const WINDOW_MS = 10 * 60 * 1000;
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  if (!checkRateLimit('download', getClientIp(req), RATE_LIMIT, WINDOW_MS)) {
    return NextResponse.json({ error: 'Demasiadas solicitudes. Intenta en unos minutos.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const session_id = body?.session_id;

  if (typeof session_id !== 'string' || !/^cs_[A-Za-z0-9_]{8,250}$/.test(session_id)) {
    return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('contratos')
    .select('folio, status, pdf_token, pdf_token_issued_at, paid_at')
    .eq('stripe_session_id', session_id)
    .maybeSingle();

  if (error) {
    console.error('[download]', error);
    return NextResponse.json({ error: 'No se pudo verificar el pago' }, { status: 503 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Contrato no encontrado' }, { status: 404 });
  }
  if (data.status !== 'paid') {
    return NextResponse.json({ error: 'Pago pendiente' }, { status: 402 });
  }
  // La sesión de pago no puede durar más que el enlace: antes devolvía el token para siempre.
  if (!isTokenFresh(data.pdf_token_issued_at, data.paid_at)) {
    return NextResponse.json({ error: 'El enlace de este contrato venció. Pide uno nuevo.', expired: true }, { status: 410 });
  }

  return NextResponse.json({ folio: data.folio, pdf_token: data.pdf_token }, { headers: NO_STORE });
}

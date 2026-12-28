import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase';
import { sendContractEmail, sendDeliveryAlert, sendSaleNotification } from '@/lib/email';
import { sendPurchase } from '@/lib/metaCapi';
import Stripe from 'stripe';

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get('stripe-signature');

  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature' }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error('[webhook] Signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status === 'paid') {
      // Update condicional pending→paid: si Stripe reintenta el webhook, la fila
      // ya está en 'paid', el update no matchea y no se reenvían los emails.
      const { data: updated, error } = await supabaseAdmin
        .from('contratos')
        .update({
          status: 'paid',
          stripe_payment_id: session.payment_intent as string,
          paid_at: new Date().toISOString(),
          pdf_token_issued_at: new Date().toISOString(),
          monto_pagado: session.amount_total, // centavos MXN
        })
        .eq('stripe_session_id', session.id)
        .eq('status', 'pending')
        .select('pdf_token, arrendador_nombre, arrendador_email, inquilino_email, estado, client_context');

      if (error) {
        console.error('[webhook] Supabase update error:', error);
        return NextResponse.json({ error: 'DB update failed' }, { status: 500 });
      }

      const contrato = updated?.[0];

      // 0 filas actualizadas tiene dos causas muy distintas: (a) reintento normal
      // de Stripe sobre una fila ya 'paid' (idempotencia, esperado), o (b) NO
      // existe fila 'pending' con este session_id → Stripe cobró pero no hay
      // contrato local: cobro sin entrega. Hay que distinguirlas y alertar en (b).
      if (!contrato) {
        const { data: current } = await supabaseAdmin
          .from('contratos')
          .select('status')
          .eq('stripe_session_id', session.id)
          .maybeSingle();

        if (!current) {
          console.error(
            `[webhook] ANOMALÍA: pago 'paid' sin fila local. session=${session.id} folio=${session.metadata?.folio} — cobro sin contrato en Supabase.`
          );
          try {
            await sendSaleNotification({
              folio: session.metadata?.folio || '(sin folio)',
              estado: session.metadata?.estado || '(desconocido)',
              montoCentavos: session.amount_total,
              arrendadorNombre: '⚠️ PAGO SIN CONTRATO LOCAL — revisar en Stripe',
              arrendadorEmail: session.metadata?.arrendador_email || null,
            });
          } catch (notifErr) {
            console.error('[webhook] Alerta de anomalía falló:', notifErr);
          }
        }
      }

      if (contrato) {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://contratos.renters.mx';
        const downloadUrl = `${appUrl}/api/pdf?token=${contrato.pdf_token}`;
        const folio = session.metadata?.folio || '';

        // Notificación de venta al dueño (una vez por venta, gracias al update condicional)
        try {
          await sendSaleNotification({
            folio,
            estado: contrato.estado,
            montoCentavos: session.amount_total,
            arrendadorNombre: contrato.arrendador_nombre,
            arrendadorEmail: contrato.arrendador_email,
          });
        } catch (notifErr) {
          console.error('[webhook] Sale notification failed:', notifErr);
        }

        const recipients = [
          { email: contrato.arrendador_email, name: contrato.arrendador_nombre || 'Arrendador', role: 'arrendador' },
          { email: contrato.inquilino_email, name: 'Inquilino', role: 'inquilino' },
        ].filter((r) => r.email);

        const undelivered: string[] = [];
        for (const recipient of recipients) {
          const send = () =>
            sendContractEmail({
              toEmail: recipient.email!,
              toName: recipient.name,
              folio,
              estado: contrato.estado,
              downloadUrl,
            });
          try {
            // Un reintento: Stripe no volverá a mandar este evento y la fila ya está pagada.
            await send().catch(send);
          } catch (emailErr) {
            // Sin el correo en el registro: es dato personal. El folio basta para encontrarlo.
            console.error(`[webhook] Correo no entregado folio=${folio} destinatario=${recipient.role}:`, emailErr);
            undelivered.push(recipient.role);
          }
        }
        if (undelivered.length > 0) {
          await sendDeliveryAlert(folio, undelivered).catch((alertErr) =>
            console.error(`[webhook] Aviso de entrega fallida no enviado folio=${folio}:`, alertErr)
          );
        }

        try {
          await sendPurchase({
            folio,
            amountCentavos: session.amount_total,
            email: contrato.arrendador_email,
            eventTime: Math.floor(Date.now() / 1000),
            sourceUrl: `${appUrl}/contrato`,
            context: contrato.client_context,
          });
        } catch (capiErr) {
          // Un fallo de Meta nunca debe devolver error a Stripe: reintentaría y la fila ya está pagada.
          console.error('[webhook] CAPI Purchase failed:', capiErr);
        }
      }

      console.log(`[webhook] Contrato pagado: session=${session.id} folio=${session.metadata?.folio}`);
    }
  }

  return NextResponse.json({ received: true });
}

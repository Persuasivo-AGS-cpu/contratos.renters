import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { contrato } from '../fixtures.mjs';

export const APP = 'http://localhost:3100';
export const MOCK = `http://127.0.0.1:${process.env.MOCK_PORT || 54399}`;
export const { chromium } = createRequire(import.meta.url)('playwright');

export const state = () => fetch(`${MOCK}/__state`).then((r) => r.json());
export const reset = () => fetch(`${MOCK}/__reset`);
export const config = (c) => fetch(`${MOCK}/__config`, { method: 'POST', body: JSON.stringify(c) });
export const insert = (table, row) => fetch(`${MOCK}/__insert`, { method: 'POST', body: JSON.stringify({ table, row }) }).then((r) => r.json());

let ip = 0;
export const newIp = () => `10.0.${Math.floor(++ip / 250)}.${ip % 250}`;
export const post = (path, body, headers = {}) =>
  fetch(APP + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': newIp(), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
export const checkout = (contract = contrato(), headers) => post('/api/checkout', { contract, plan: 'basico', variant: 'a' }, headers);

// Lo que manda Stripe al confirmarse un pago, con firma válida para la clave sintética.
export async function pay(sessionId, { secret = process.env.STRIPE_WEBHOOK_SECRET, ...changes } = {}) {
  const session = (await state()).sessions.find((s) => s.id === sessionId);
  const payload = JSON.stringify({
    id: 'evt_test', object: 'event', type: 'checkout.session.completed',
    data: { object: { ...session, status: 'complete', payment_status: 'paid', ...changes } },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  return fetch(`${APP}/api/webhook`, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${v1}` }, body: payload });
}
export const sessionFrom = (url) => /cs_test_\w+/.exec(url)[0];
export const basic = (s) => ({ authorization: `Basic ${Buffer.from(s).toString('base64')}` });

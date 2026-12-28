// Backend falso para las pruebas de punta a punta: PostgREST mínimo (Supabase),
// Stripe y Resend, todo en memoria y con datos sintéticos. Nunca toca servicios reales.
const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.MOCK_PORT || 54399);
const APP = process.env.MOCK_APP_URL || 'http://localhost:3100';
const db = { contratos: [], leads: [], waitlist: [], funnel_events: [] };
const sessions = new Map();
const emails = [];
let failEmails = false;
let failInserts = 0;
const UNIQUE = { contratos: ['folio', 'stripe_session_id', 'pdf_token'] };

function matches(row, key, expr) {
  const [op, ...rest] = expr.split('.');
  const val = rest.join('.');
  const cur = row[key];
  if (op === 'eq') return String(cur) === val;
  if (op === 'is') return val === 'null' ? cur == null : String(cur) === val;
  if (op === 'not') return !matches(row, key, val);
  if (op === 'gte') return cur != null && String(cur) >= val;
  if (op === 'gt') return cur != null && String(cur) > val;
  if (op === 'lt') return cur != null && String(cur) < val;
  if (op === 'like') return new RegExp('^' + val.replace(/[*%]/g, '.*') + '$').test(String(cur));
  if (op === 'in') return val.slice(1, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).includes(String(cur));
  throw new Error('operador no soportado: ' + expr);
}
function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  return [...out, cur];
}
function logic(row, expr) {
  const m = /^(and|or)\((.*)\)$/.exec(expr);
  if (m) {
    const parts = splitTop(m[2]);
    return m[1] === 'and' ? parts.every((p) => logic(row, p)) : parts.some((p) => logic(row, p));
  }
  const i = expr.indexOf('.');
  return matches(row, expr.slice(0, i), expr.slice(i + 1));
}
function filter(rows, params) {
  return rows.filter((row) => {
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
      if (k === 'or') { if (!logic(row, `or${v}`)) return false; } else if (!matches(row, k, v)) return false;
    }
    return true;
  });
}
const read = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const body = await read(req);
  try {
    // --- control de las pruebas ---
    if (url.pathname === '/__state') return send(res, 200, { db, emails, sessions: [...sessions.values()] });
    if (url.pathname === '/__reset') {
      for (const k of Object.keys(db)) db[k] = [];
      sessions.clear(); emails.length = 0; failEmails = false; failInserts = 0;
      return send(res, 200, {});
    }
    if (url.pathname === '/__config') {
      const c = JSON.parse(body);
      if ('failEmails' in c) failEmails = c.failEmails;
      if ('failInserts' in c) failInserts = c.failInserts;
      return send(res, 200, {});
    }
    if (url.pathname === '/__insert') {
      const { table, row } = JSON.parse(body);
      db[table].push(row);
      return send(res, 200, row);
    }
    // --- Stripe ---
    if (url.pathname === '/v1/checkout/sessions' && req.method === 'POST') {
      const p = new URLSearchParams(body);
      const id = 'cs_test_' + crypto.randomBytes(12).toString('hex');
      const metadata = {};
      for (const [k, v] of p) { const m = /^metadata\[(.+)\]$/.exec(k); if (m) metadata[m[1]] = v; }
      const s = { id, object: 'checkout.session', status: 'open', payment_status: 'unpaid', url: `${APP}/__stripe/${id}`,
        amount_total: Number(p.get('line_items[0][price_data][unit_amount]')), metadata, raw: Object.fromEntries(p) };
      sessions.set(id, s);
      return send(res, 200, s);
    }
    let m = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(url.pathname);
    if (m) {
      const s = sessions.get(m[1]);
      if (!s) return send(res, 404, { error: { type: 'invalid_request_error', message: 'No such session' } });
      if (m[2]) s.status = 'expired';
      return send(res, 200, s);
    }
    // --- Resend ---
    if (url.pathname === '/emails') {
      if (failEmails) return send(res, 422, { name: 'validation_error', message: 'mock failure', statusCode: 422 });
      emails.push(JSON.parse(body));
      return send(res, 200, { id: crypto.randomUUID() });
    }
    // --- PostgREST ---
    m = /^\/rest\/v1\/(\w+)$/.exec(url.pathname);
    if (m) {
      const table = m[1];
      const single = (req.headers.accept || '').includes('vnd.pgrst.object');
      const prefer = req.headers.prefer || '';
      const reply = (rows) => {
        const range = { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
        if (single) return rows.length === 1 ? send(res, 200, rows[0], range)
          : send(res, 406, { code: 'PGRST116', message: 'no single row', details: `The result contains ${rows.length} rows` });
        return send(res, 200, rows, range);
      };
      if (req.method === 'HEAD') {
        const rows = filter(db[table], url.searchParams);
        res.writeHead(200, { 'content-range': `0-0/${rows.length}` });
        return res.end();
      }
      if (req.method === 'GET') {
        let rows = filter(db[table], url.searchParams);
        if ((url.searchParams.get('order') || '').startsWith('created_at.desc')) rows = [...rows].reverse();
        const limit = url.searchParams.get('limit');
        return reply(limit ? rows.slice(0, Number(limit)) : rows);
      }
      if (req.method === 'POST') {
        if (failInserts > 0 && table === 'contratos') { failInserts--; return send(res, 409, { code: '23505', message: 'duplicate key' }); }
        const conflict = url.searchParams.get('on_conflict');
        for (const input of [JSON.parse(body)].flat()) {
          const dup = (UNIQUE[table] || []).some((c) => input[c] != null && db[table].some((r) => r[c] === input[c]));
          if (dup) return send(res, 409, { code: '23505', message: 'duplicate key' });
          const prev = conflict && db[table].find((r) => conflict.split(',').every((c) => r[c] === input[c]));
          if (prev) { if (!prefer.includes('ignore-duplicates')) Object.assign(prev, input); continue; }
          db[table].push({ id: crypto.randomUUID(), created_at: new Date().toISOString(), paid_at: null, pdf_token_issued_at: null,
            ...(table === 'contratos' ? { pdf_token: crypto.randomUUID() } : {}), ...input });
        }
        return send(res, 201, prefer.includes('return=representation') ? db[table].slice(-1) : undefined);
      }
      if (req.method === 'PATCH') {
        const rows = filter(db[table], url.searchParams);
        rows.forEach((r) => Object.assign(r, JSON.parse(body)));
        return prefer.includes('return=representation') ? reply(rows) : send(res, 204);
      }
    }
    send(res, 404, { error: 'mock: ruta no soportada ' + req.method + ' ' + url.pathname });
  } catch (e) {
    send(res, 500, { error: String(e) });
  }
}).listen(PORT, () => console.log('mock en ' + PORT));

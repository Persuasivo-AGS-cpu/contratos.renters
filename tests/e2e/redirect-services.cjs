// Se precarga con NODE_OPTIONS=--require en el servidor de Next bajo prueba: manda a
// api.stripe.com y api.resend.com al backend falso, y bloquea cualquier otro host externo.
const http = require('node:http');
const https = require('node:https');
const port = Number(process.env.MOCK_PORT || 54399);

https.request = function (options, ...rest) {
  const host = options && (options.host || options.hostname);
  if (host === 'api.stripe.com') {
    const req = http.request({ ...options, protocol: 'http:', host: '127.0.0.1', hostname: '127.0.0.1', port, agent: false }, ...rest);
    // El SDK de Stripe escribe el cuerpo al recibir 'secureConnect', que HTTP simple no emite.
    req.on('socket', (s) => s.once('connect', () => s.emit('secureConnect')));
    return req;
  }
  throw new Error('Prueba e2e: host externo bloqueado: ' + host);
};

const realFetch = globalThis.fetch;
globalThis.fetch = function (input, init) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname === 'api.resend.com') return realFetch(`http://127.0.0.1:${port}${url.pathname}`, init);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) return Promise.reject(new Error('Prueba e2e: host externo bloqueado: ' + url.hostname));
  return realFetch(input, init);
};

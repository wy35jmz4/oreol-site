// Oreol v19
const maxBytes = 4096;
function result(status) {
  return Response.json({ accepted: status === 200 }, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
}

function validContact(contact) {
  if (typeof contact !== 'string' || contact.length > 254 || /[\s\p{C}]/u.test(contact)) return false;
  if (/^(?:@|(?:https?:\/\/)?t\.me\/)[a-z0-9_]{4,32}$/i.test(contact)) return true;
  const [user, domain, extra] = contact.split('@');
  if (extra !== undefined || !domain || !/^[a-z0-9_][a-z0-9_+.'%-]{0,63}$/i.test(user)) return false;
  const parts = domain.split('.');
  return !user.endsWith('.') && !user.includes('..') && parts.length > 1 &&
    parts.every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/preorder') return env.ASSETS.fetch(request);
    if (request.method === 'GET') {
      return Response.json({ version: 16, ready: typeof env.ORDERS?.limit === 'function' },
        { headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.method !== 'POST') return result(405);
    if (request.headers.get('Origin') !== url.origin) return result(403);
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return result(415);
    if (!request.body || Number(request.headers.get('Content-Length')) > maxBytes) return result(413);
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    try {
      const quota = await env.ORDERS.limit({ key });
      if (!quota.success) return result(429);
    } catch {
      return result(503);
    }
    const buffer = new Uint8Array(maxBytes);
    let offset = 0;
    for await (const chunk of request.body) {
      if (offset + chunk.length > maxBytes) return result(413);
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    let body;
    try {
      body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset)));
    } catch {
      return result(400);
    }
    if (!body || Object.keys(body).sort().join('|') !== 'contact|name|quantity|website') return result(400);
    const { name, contact, quantity, website } = body;
    if (website !== '' || typeof name !== 'string' || name.length > 80 ||
        !/^\p{L}[\p{L}\p{M}0-9 .’'\-]*$/u.test(name) || /[\r\n]/.test(name) ||
        !validContact(contact) || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) return result(422);
    try {
      const response = await fetch('https://formsubmit.co/ajax/oreol.preorder@gmail.com', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Referer: url.origin + '/' },
        body: JSON.stringify({ _subject: 'Заявка на предзаказ Oreol', name, contact, quantity: String(quantity) })
      });
      const data = await response.json();
      if (/activat|confirm your email/i.test(String(data.message || ''))) return result(409);
      if (!response.ok) return result(502);
      return result(data.success === true || data.success === 'true' ? 200 : 502);
    } catch {
      return result(502);
    }
  }
};

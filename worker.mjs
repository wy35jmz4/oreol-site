const maxBytes = 4096;
function result(status, code) {
  return Response.json({ accepted: status === 200, code }, {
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
  async scheduled(event, env) {
    await initialize(env.PREORDERS);
    await deliver(env.PREORDERS);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/preorder') return env.ASSETS.fetch(request);
    if (request.method === 'GET') {
      return Response.json({ version: 19, ready: !!env.PREORDERS && typeof env.ORDERS?.limit === 'function' },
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
    const { name, quantity, website } = body;
    if (typeof body.contact !== 'string') return result(422, 'contact');
    const contact = body.contact.replace(/^@(?=[^@]+@)/, '');
    if (!validContact(contact)) return result(422, 'contact');
    if (website !== '' || typeof name !== 'string' || name.length > 80 ||
        !/^\p{L}[\p{L}\p{M}0-9 .’'\-]*$/u.test(name) || /[\r\n]/.test(name) ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > 999) return result(422);

    const id = request.headers.get('X-Order-Id') || crypto.randomUUID();
    if (!/^[a-f0-9-]{36}$/i.test(id)) return result(400);
    const db = env.PREORDERS;
    try {
      await initialize(db);
      await db.prepare(`INSERT INTO orders (id,name,contact,quantity,origin,created_at)
        VALUES (?,?,?,?,?,datetime('now')) ON CONFLICT(id) DO NOTHING`)
        .bind(id,name,contact,quantity,url.origin).run();
    } catch {
      return result(503);
    }
    ctx.waitUntil(deliver(db));
    return result(200);
  }
};

async function initialize(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL,
    quantity INTEGER NOT NULL, origin TEXT NOT NULL, created_at TEXT NOT NULL,
    status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0,
    next_try INTEGER DEFAULT 0, last_error TEXT
  )`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS due ON orders(status,next_try)').run();
}

async function deliver(db) {
  const now = Date.now();
  // Claim a single due order atomically. An expired lease can be reclaimed.
  const row = await db.prepare(`UPDATE orders SET status='sending', next_try=?, attempts=attempts+1
    WHERE id=(SELECT id FROM orders WHERE status IN ('pending','sending') AND next_try<=?
      AND NOT EXISTS (SELECT 1 FROM orders WHERE status='sending' AND next_try>?)
      AND NOT EXISTS (SELECT 1 FROM orders WHERE status='pending' AND last_error='mail-429' AND next_try>?)
      ORDER BY next_try,created_at LIMIT 1) RETURNING *`)
    .bind(now+60000,now,now,now).first();
  if (!row) return;
  const {error,delay=0} = await sendMail(row);
  const retry = error && row.attempts < 9;
  const status = !error ? 'sent' : retry ? 'pending' : 'failed';
  const backoff = Math.min(3600000,300000 * 2 ** (row.attempts-1));
  await db.prepare(`UPDATE orders SET status=?, last_error=?, next_try=? WHERE id=? AND attempts=?`)
    .bind(status,error||null,retry ? Date.now()+Math.max(backoff,delay) : 0,row.id,row.attempts).run();
}

async function sendMail({id,name,contact,quantity,origin}) {
    const fields = new FormData();
    fields.set('_subject', 'Заявка на предзаказ Oreol');
    fields.set('_url', origin + '/');
    fields.set('order_id', id);
    fields.set('name', name);
    fields.set('contact', contact);
    fields.set('quantity', String(quantity));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('https://formsubmit.co/ajax/oreol.preorder@gmail.com', {
        method: 'POST', redirect: 'manual', signal: controller.signal,
        headers: { Accept: 'application/json', Referer: origin + '/', Origin: origin },
        body: fields
      });

      if (response.status === 429) {
        const retry = response.headers.get('Retry-After');
        const delay = /^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry)-Date.now();
        return {error:'mail-429',delay:Number.isFinite(delay) ? delay : 0};
      }
      const data = await response.json().catch(()=>null);
      if (/activat|confirm your email/i.test(String(data?.message||''))) return {error:'activation'};
      if (!response.ok) return {error:'mail-'+response.status};
      return data?.success===true || data?.success==='true' ? {} : {error:'mail-rejected'};
    } catch {
      return {error:'mail-network'};
    } finally {
      clearTimeout(timeout);
    }
}

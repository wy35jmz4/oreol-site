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
    await setupBot(env).catch(() => {});
    for (let i=0;i<5 && await deliver(env);i++) {}
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/telegram') return webhook(request,env);
    if (url.pathname !== '/api/preorder') return env.ASSETS.fetch(request);
    if (request.method === 'GET') {
      if(configured(env)) ctx.waitUntil(recoverSetup(env).catch(()=>{}));
      return Response.json({ version: 21, ready: !!env.PREORDERS && typeof env.ORDERS?.limit === 'function' },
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
    ctx.waitUntil(deliver(env));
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

async function deliver(env) {
  if (!configured(env)) return;
  const db = env.PREORDERS;
  const now = Date.now();
  // Claim a single due order atomically. An expired lease can be reclaimed.
  const row = await db.prepare(`UPDATE orders SET status='sending', next_try=?, attempts=attempts+1
    WHERE id=(SELECT id FROM orders WHERE status IN ('pending','sending') AND next_try<=?
      AND NOT EXISTS (SELECT 1 FROM orders WHERE status='sending' AND next_try>?)
      AND NOT EXISTS (SELECT 1 FROM orders WHERE status='pending' AND last_error='tg-429' AND next_try>?)
      ORDER BY next_try,created_at LIMIT 1) RETURNING *`)
    .bind(now+60000,now,now,now).first();
  if (!row) return;
  const {error,delay=0} = await notify(env,row);
  const retry = error && row.attempts < 9;
  const status = !error ? 'sent' : retry ? 'pending' : 'failed';
  const backoff = Math.min(3600000,300000 * 2 ** (row.attempts-1));
  await db.prepare(`UPDATE orders SET status=?, last_error=?, next_try=? WHERE id=? AND attempts=?`)
    .bind(status,error||null,retry ? Date.now()+Math.max(backoff,delay) : 0,row.id,row.attempts).run();
  return !error;
}

const endpoint = 'https://oreol.capybararobro.workers.dev/api/telegram';
const commands = {stats:'Статистика', today:'Заявки за сегодня', last:'Последние 5 заявок', export:'Выгрузка для Excel', total:'Всего устройств'};
const help = Object.entries(commands).map(([k,v])=>'/'+k+' — '+v).join('\n');
const configured = env => !!env.TELEGRAM_BOT_TOKEN && /^[1-9]\d+$/.test(env.TELEGRAM_CHAT_ID || '');
async function telegram(env,method,data) {
  const form = data instanceof FormData;
  let res;
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  try {
    res = await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN.trim()+'/'+method, {
      method:'POST', redirect:'manual', signal:controller.signal,
      headers:form ? {} : {'Content-Type':'application/json'},
      body:form ? data : JSON.stringify(data)
    });
    const body = await res.json();
    if (res.ok && body.ok) return body.result;
    throw {status:body.error_code || res.status,seconds:body.parameters?.retry_after};
  } catch(e) {
    throw {error:'tg-'+(e.status || res?.status || (controller.signal.aborted?'timeout':e.name || 'network')),delay:(Number(e.seconds)||0)*1000};
  } finally { clearTimeout(timer); }
}
function send(env,text) {
  return telegram(env,'sendMessage',{chat_id:env.TELEGRAM_CHAT_ID,text,protect_content:true,link_preview_options:{is_disabled:true}});
}
async function secret(env) {
  const bytes = new TextEncoder().encode('oreol-webhook-v1:'+env.TELEGRAM_BOT_TOKEN.trim());
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function setupBot(env) {
  if (!configured(env)) return;
  const db = env.PREORDERS;
  await db.prepare('CREATE TABLE IF NOT EXISTS bot_state (id INTEGER PRIMARY KEY, state TEXT, updated TEXT)').run();
  const last = await db.prepare('SELECT state FROM bot_state WHERE id=1').first();
  if (last?.state==='ready') return;
  let state, step='identity';
  try {
    const me = await telegram(env,'getMe',{});
    if (me.username!=='oreol_agent') throw {error:'wrong-bot'};
    step='webhook';
    await telegram(env,'setWebhook',{url:endpoint,secret_token:await secret(env),allowed_updates:['message']});
    step='menu';
    await telegram(env,'setMyCommands',{commands:Object.entries(commands).map(([command,description])=>({command,description})),scope:{type:'chat',chat_id:env.TELEGRAM_CHAT_ID}});
    step='check';
    const hook = await telegram(env,'getWebhookInfo',{});
    if (hook.url!==endpoint) throw {error:'wrong-url'};
    step='welcome';
    await send(env,'✅ Oreol подключён. Это проверка уведомлений.\n\n'+help);
    state='ready';
  } catch(e) { state=step+'-'+(e.error || 'setup-error'); }
  await db.prepare("INSERT OR REPLACE INTO bot_state VALUES(1,?,datetime('now'))").bind(state).run();
}
async function totals(db,where='') {
  const r=await db.prepare('SELECT count(*) AS n,coalesce(sum(quantity),0) AS units FROM orders '+where).first();
  return 'Заявок: '+r.n+' · Заказанных устройств: '+r.units;
}
const line = r => r.created+' МСК\n'+r.name+' · '+r.contact+' · '+r.quantity+' шт.';
const selectRows = "SELECT datetime(created_at,'+3 hours') AS created,name,contact,quantity FROM orders ";
const today = "WHERE created_at >= datetime('now','+3 hours','start of day','-3 hours') ";
const newest = 'ORDER BY created_at DESC,rowid DESC ';
async function notify(env,row) {
  try {
    const date=new Date(Date.parse(row.created_at.replace(' ','T')+'Z')+10800000).toISOString().slice(0,19).replace('T',' ');
    await send(env,'🟢 Новый предзаказ Oreol\n'+line({...row,created:date})+'\n\n'+await totals(env.PREORDERS));
    return {};
  } catch(e) { return {error:e.error||'tg-failed',delay:e.delay}; }
}

async function exportOrders(env) {
  const db=env.PREORDERS;
  const escape = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const row = cells=>'<Row>'+cells.map(c=>'<Cell><Data ss:Type="'+(typeof c==='number'?'Number':'String')+'">'+escape(c)+'</Data></Cell>').join('')+'</Row>';
  const start='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Oreol"><Table>'+[150,160,240,100].map(w=>'<Column ss:Width="'+w+'"/>').join('')+row(['Дата (МСК)','Имя','Контакт','Количество']);
  let cursor=0;
  for(let page=1;page<=12;page++) {
    const {results}=await db.prepare(selectRows.replace('SELECT ','SELECT rowid AS seq,')+'WHERE rowid>? ORDER BY rowid LIMIT 1000').bind(cursor).all();
    if (!results.length) return page===1 ? send(env,'Заявок пока нет.') : undefined;
    const xml=start+results.map(r=>row([r.created,r.name,r.contact,r.quantity])).join('')+'</Table></Worksheet></Workbook>';
    const data=new FormData();
    data.set('chat_id',env.TELEGRAM_CHAT_ID);
    data.set('document',new Blob([xml],{type:'application/xml'}),'Oreol-'+page+'.xml');
    await telegram(env,'sendDocument',data);
    if (results.length<1000) return;
    cursor=results.at(-1).seq;
  }
  await send(env,'Выгружены первые 12 000 записей. Полный список доступен в D1.');
}
async function webhook(request,env) {
  if(request.method!=='POST' || !configured(env)) return new Response(null,{status:403});
  const token=request.headers.get('X-Telegram-Bot-Api-Secret-Token');
  if(!token || token!==await secret(env)) return new Response(null,{status:403});
  const update=await request.json().catch(()=>null);
  const m=update?.message;
  const owner=env.TELEGRAM_CHAT_ID;
  const ok=()=>new Response('ok');
  if(m?.chat?.type!=='private'||String(m.chat.id)!==owner||String(m.from?.id)!==owner||!m.text?.startsWith('/')) return ok();
  const cmd=m.text.slice(1).split(/[\s@]/)[0].toLowerCase();
  const db=env.PREORDERS;
  try {
    if(cmd==='export') await exportOrders(env);
    else if(cmd==='stats'||cmd==='total') {
      let text='Oreol · Всего\n'+await totals(db);
      if(cmd==='stats') text+='\n\nСегодня (МСК)\n'+await totals(db,today);
      await send(env,text);
    } else if(cmd==='today'||cmd==='last') {
      const filter=cmd==='today'?today:'';
      const {results}=await db.prepare(selectRows+filter+newest+'LIMIT '+(filter?51:5)).all();
      const title=filter?'Сегодня · '+await totals(db,today):'Последние заявки';
      if (!results.length) await send(env,title+'\nЗаявок пока нет.');
      for(let i=0;i<Math.min(50,results.length);i+=5) await send(env,title+'\n\n'+results.slice(i,i+5).map(line).join('\n\n'));
      if(results.length>50) await send(env,'Показаны последние 50. Остальные — /export');
    } else await send(env,'Oreol · Предзаказы\n\n'+help);
  } catch { return new Response(null,{status:503}); }
  return ok();
}

// Allow one recovery after a legacy transport failure. Atomic claim prevents duplicate setup.
async function recoverSetup(env) {
  const db=env.PREORDERS;
  if(await db.prepare("UPDATE bot_state SET state='recovering' WHERE id=1 AND state='tg-network' RETURNING id").first()) await setupBot(env);
}

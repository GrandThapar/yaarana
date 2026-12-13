// Yaarana helper (Cloudflare Worker).
//   GET  /turn    -> short-lived TURN servers so calls connect on strict networks
//   POST /notify  -> sends a push notification to the other person in a room
//
// Settings (Worker > Settings > Variables and Secrets):
//   ALLOWED_ORIGIN            https://grandthapar.github.io
//   APP_URL                   https://grandthapar.github.io/yaarana/
//   FIREBASE_DB_URL           your Realtime Database address (ends in firebasedatabase.app)
//   FIREBASE_SERVICE_ACCOUNT  (Secret) the whole service-account JSON file from Firebase
//   TURN_KEY_ID               (optional) Cloudflare Realtime TURN key ID
//   TURN_KEY_API_TOKEN        (optional, Secret) that key's API token

const enc = new TextEncoder();
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlStr = s => b64url(enc.encode(s));
let gTok = { v: '', until: 0 };
const hits = new Map();

async function googleToken(env) {
  if (gTok.v && Date.now() < gTok.until) return gTok.v;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64urlStr(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----|\s/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + claim));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + claim + '.' + b64url(sig)
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('google auth failed');
  gTok = { v: j.access_token, until: Date.now() + 50 * 60e3 };
  return gTok.v;
}

function limited(id) {
  const now = Date.now(), list = (hits.get(id) || []).filter(t => now - t < 60e3);
  list.push(now); hits.set(id, list);
  return list.length > 40;
}

async function notify(req, env, json) {
  const { room, to, from, title, body, kind } = await req.json().catch(() => ({}));
  const okId = s => typeof s === 'string' && /^[A-Za-z0-9]{6,40}$/.test(s);
  if (!/^[A-Z0-9]{4,8}$/.test(room || '') || !okId(from) || (kind !== 'knock' && (!okId(to) || to === from))) return json({ error: 'bad request' }, 400);
  if (limited(from)) return json({ error: 'slow down' }, 429);
  const db = String(env.FIREBASE_DB_URL || '').replace(/\/$/, '');
  const tok = await googleToken(env);
  const q = '?access_token=' + encodeURIComponent(tok);
  if (kind === 'knock') {
    const [kn, mem] = await Promise.all([
      fetch(`${db}/rooms/${room}/knock/${from}.json${q}`).then(r => r.json()),
      fetch(`${db}/rooms/${room}/members.json${q}`).then(r => r.json())
    ]);
    if (!kn || !kn.n || kn.st) return json({ ok: false });
    const targets = Object.entries(mem || {}).filter(([k, m]) => m && m.fcm && k !== from).slice(0, 10);
    for (const [k, m] of targets) await sendPush(env, tok, db, q, room, k, m.fcm, 'Yaarana', String(kn.n).slice(0, 24) + ' wants to join your room', false);
    return json({ ok: true, sent: targets.length });
  }
  const [mt, mf] = await Promise.all([
    fetch(`${db}/rooms/${room}/members/${to}.json${q}`).then(r => r.json()),
    fetch(`${db}/rooms/${room}/members/${from}.json${q}`).then(r => r.json())
  ]);
  if (!mt || !mt.fcm || !mf) return json({ ok: false, reason: 'no token' });
  const ok = await sendPush(env, tok, db, q, room, to, mt.fcm, title, body, kind === 'call');
  return json({ ok });
}

async function sendPush(env, tok, db, q, room, to, fcm, title, body, call) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const app = String(env.APP_URL || '').replace(/\/?$/, '/');
  const msg = {
    message: {
      token: fcm,
      webpush: {
        headers: { Urgency: 'high', TTL: call ? '45' : '3600' },
        notification: {
          title: String(title || 'Yaarana').slice(0, 60),
          body: String(body || '').slice(0, 140),
          icon: app + 'icon-192.png', badge: app + 'icon-192.png',
          tag: (call ? 'call-' : 'msg-') + room, renotify: true,
          requireInteraction: call
        },
        fcm_options: { link: app + '#' + room }
      }
    }
  };
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify(msg)
  });
  if (r.status === 404 || r.status === 400) {
    const t = await r.text();
    if (/UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(t))
      await fetch(`${db}/rooms/${room}/members/${to}/fcm.json${q}`, { method: 'DELETE' });
    return false;
  }
  return r.ok;
}

async function turn(env, json) {
  const stun = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: stun });
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 14400 })
  });
  if (!r.ok) return json({ iceServers: stun });
  return json(await r.json());
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = !allowed.length || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': ok ? (origin || '*') : (allowed[0] || '*'),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin'
    };
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!ok) return json({ error: 'forbidden' }, 403);
    const path = new URL(req.url).pathname;
    try {
      if (path === '/turn') return await turn(env, json);
      if (path === '/notify' && req.method === 'POST') return await notify(req, env, json);
      return json({ ok: true, app: 'yaarana' });
    } catch (e) {
      return json({ error: 'failed' }, 500);
    }
  }
};

/* Bizarre Duel game server (Cloudflare Worker + Durable Objects).
 *
 * The battle runs in lockstep: both browsers play the same moves with the same dice, so the
 * server never has to draw the cards. What the server does is referee:
 *  - Rooms hold at most two players, one host and one guest. Roles are set here, not by the browser.
 *  - Every move a player sends is stamped here with a fresh random number. Both screens roll that
 *    move's dice from it, so nobody can know or choose the dice before their move is locked in.
 *  - A player's move list can only grow. Rewriting earlier moves is refused and stops the match.
 *  - After every move each screen reports the HP and energy of every card. If the two reports
 *    differ (someone edited their game), the server calls the match off on both screens.
 *  - Each browser also checks that the other player's moves are allowed (enough energy, etc.).
 * The Lobby object pairs players who press "Find a match" and hands them a fresh room code.
 */

import FILES from './assets.js';

const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 5 }, () => CODE_ABC[rand32() % CODE_ABC.length]).join('');
const MOVE_CHARS = /^[sg12tadph]*$/; // strike guard special special2 tag + Heaven's Door picks
const MAX_LOG = 4000, MAX_MSG = 16384, GRACE_MS = 20000, RESERVE_MS = 120000;
const SERVER_KEYS = new Set(['sl', 'role']);

function rand32() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
function token() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); }
const send = (ws, o) => { try { ws.send(JSON.stringify(o)); } catch (e) { } };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/ws\/room\/([A-Z0-9]{5})$/);
    if (m || url.pathname === '/ws/match') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const ns = m ? env.ROOMS : env.LOBBY;
      return ns.get(ns.idFromName(m ? m[1] : 'main')).fetch(req);
    }
    return serveFile(url.pathname);
  }
};

const TYPES = { html: 'text/html; charset=utf-8', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
function serveFile(path) {
  if (path === '/' ) path = '/index.html';
  if (!/\.[a-z]+$/.test(path)) path += '.html';
  const body = FILES[path];
  if (body === undefined) return new Response('Not found', { status: 404 });
  const ext = path.split('.').pop();
  return new Response(body, { headers: { 'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': ext === 'html' ? 'no-cache' : 'public, max-age=86400' } });
}

export class Room {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }

  live() { return this.ctx.getWebSockets().map(ws => ({ ws, a: ws.deserializeAttachment() })).filter(x => x.a && x.a.peer); }
  async ghosts() { return (await this.ctx.storage.get('ghosts')) || {}; }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/reserve') { await this.ctx.storage.put('reserved', Date.now()); return new Response('ok'); }
    const role = url.searchParams.get('role'), tok = url.searchParams.get('token') || '';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const fail = why => { send(server, { t: 'status', ok: false, why }); server.close(1000, why); };
    if (role !== 'host' && role !== 'guest') { fail('invalid'); return new Response(null, { status: 101, webSocket: client }); }

    const live = this.live().filter(x => x.ws !== server), ghosts = await this.ghosts();
    let a = null, resumed = false;
    if (tok) {
      // coming back after a dropped connection: take the old seat back, with everything already played
      const old = live.find(x => x.a.token === tok);
      if (old) { a = old.a; old.ws.serializeAttachment(null); try { old.ws.close(1000, 'replaced'); } catch (e) { } }
      else if (ghosts[tok]) { a = ghosts[tok]; delete ghosts[tok]; await this.ctx.storage.put('ghosts', ghosts); }
      if (a) resumed = true;
    }
    if (!a) {
      const seats = [...live.map(x => x.a), ...Object.values(ghosts)];
      if (seats.length >= 2) { fail('full'); return new Response(null, { status: 101, webSocket: client }); }
      if (role === 'host' && seats.some(s => s.role === 'host')) { fail('taken'); return new Response(null, { status: 101, webSocket: client }); }
      if (role === 'guest') {
        if (seats.some(s => s.role === 'guest')) { fail('full'); return new Response(null, { status: 101, webSocket: client }); }
        const reserved = (await this.ctx.storage.get('reserved')) || 0;
        if (!seats.some(s => s.role === 'host') && Date.now() - reserved > RESERVE_MS) { fail('noroom'); return new Response(null, { status: 101, webSocket: client }); }
      }
      a = { peer: 'p' + token().slice(0, 10), token: token(), role, pres: {}, sl: [] };
    }
    a.rl = { t: Date.now(), n: 0 };
    delete a.until;
    server.serializeAttachment(a);
    send(server, { t: 'welcome', peer: a.peer, token: a.token, resumed });
    send(server, { t: 'status', ok: true });
    await this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  async broadcast(extra) {
    const live = this.live(), ghosts = Object.values(await this.ghosts());
    const seats = [...live.map(x => x.a), ...ghosts];
    for (const { ws, a } of live) {
      send(ws, { t: 'peers', peers: seats.map(s => ({ peer: s.peer, sameTab: s.peer === a.peer, isMe: s.peer === a.peer, presence: { ...s.pres, role: s.role, sl: s.sl } })) });
      if (extra) send(ws, extra);
    }
  }

  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment();
    if (!a || !a.peer) return;
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    const now = Date.now();
    if (now - a.rl.t > 5000) a.rl = { t: now, n: 0 };
    if (++a.rl.n > 60) { send(ws, { t: 'status', ok: false, why: 'busy' }); ws.close(1008, 'busy'); return; }
    let d; try { d = JSON.parse(raw); } catch (e) { return; }
    if (d.t === 'leave') { ws.serializeAttachment(null); ws.close(1000, 'left'); await this.broadcast(); return; }
    if (d.t !== 'presence' || !d.patch || typeof d.patch !== 'object' || Array.isArray(d.patch)) { ws.serializeAttachment(a); return; }

    let voidWhy = null;
    const p = d.patch, newGame = typeof p.g === 'number' && p.g !== a.pres.g;
    if (newGame) { a.sl = []; a.pres.log = ''; } // a new game starts with a fresh move list
    for (const k of Object.keys(p)) {
      if (SERVER_KEYS.has(k)) continue;
      if (k === 'log') {
        const nu = typeof p.log === 'string' ? p.log : '', old = typeof a.pres.log === 'string' ? a.pres.log : '';
        if (!MOVE_CHARS.test(nu) || nu.length > MAX_LOG) { voidWhy = 'bad-move'; continue; }
        if (nu === '') { a.sl = []; a.pres.log = ''; continue; }
        if (!nu.startsWith(old)) { voidWhy = 'rewrite'; continue; } // a move list can only grow
        for (let i = old.length; i < nu.length; i++) a.sl.push(rand32() >>> 1); // fresh dice for each new move
        a.pres.log = nu;
        continue;
      }
      if (p[k] === null) delete a.pres[k]; else a.pres[k] = p[k];
    }
    if (p.bad != null) voidWhy = voidWhy || 'illegal-move';

    // compare the two screens' HP/energy reports for the same game (both list the host's side first)
    if (!voidWhy && a.pres.cs && typeof a.pres.cs === 'object') {
      const other = this.live().map(x => x.a).find(o => o.peer !== a.peer);
      if (other && other.pres.g === a.pres.g && other.pres.cs && typeof other.pres.cs === 'object') {
        for (const k in a.pres.cs) {
          const x = a.pres.cs[k], y = other.pres.cs[k];
          if (typeof x === 'string' && typeof y === 'string' && x !== y) { voidWhy = 'desync'; break; }
        }
      }
    }
    ws.serializeAttachment(a);
    await this.broadcast(voidWhy ? { t: 'void', why: voidWhy } : null);
  }

  async webSocketClose(ws) { await this.dropped(ws); }
  async webSocketError(ws) { await this.dropped(ws); }
  async dropped(ws) {
    const a = ws.deserializeAttachment();
    if (!a || !a.peer) return;
    ws.serializeAttachment(null);
    // keep the seat for a short while so a quick reconnect carries on the match
    const ghosts = await this.ghosts();
    a.until = Date.now() + GRACE_MS;
    ghosts[a.token] = a;
    await this.ctx.storage.put('ghosts', ghosts);
    await this.ctx.storage.setAlarm(Date.now() + GRACE_MS + 500);
    await this.broadcast();
  }
  async alarm() {
    const ghosts = await this.ghosts(), now = Date.now();
    let changed = false, next = 0;
    for (const k in ghosts) { if (ghosts[k].until <= now) { delete ghosts[k]; changed = true; } else next = Math.max(next, ghosts[k].until); }
    await this.ctx.storage.put('ghosts', ghosts);
    if (next) await this.ctx.storage.setAlarm(next + 500);
    if (changed) await this.broadcast();
    if (!Object.keys(ghosts).length && !this.live().length) await this.ctx.storage.deleteAll();
  }
}


export class Lobby {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  async fetch(req) {
    const [client, server] = Object.values(new WebSocketPair());
    const waiting = this.ctx.getWebSockets();
    this.ctx.acceptWebSocket(server);
    for (const other of waiting) {
      const code = newCode();
      const room = this.env.ROOMS.get(this.env.ROOMS.idFromName(code));
      await room.fetch('https://room/reserve');
      try { other.send(JSON.stringify({ t: 'matched', code, role: 'host' })); } catch (e) { try { other.close(); } catch (x) { } continue; }
      try { other.close(1000, 'matched'); } catch (e) { }
      send(server, { t: 'matched', code, role: 'guest' });
      server.close(1000, 'matched');
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage() { }
  webSocketClose(ws) { try { ws.close(); } catch (e) { } }
}

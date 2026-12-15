// node --test tests/ai-invite.mjs (Node 22.15+)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHash, timingSafeEqual } from 'node:crypto';

// Exercise the actual Worker and Durable Object handlers. Supply Cloudflare's
// base class, timing-safe comparison and a stand-in hibernating editor socket.
const hook = registerHooks({
  resolve(name, context, next) {
    if (name !== 'cloudflare:workers') return next(name, context);
    return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {}' };
  },
});
const { default: edge, LukisLink } = await import('../site/edge.mjs');
hook.deregister();
crypto.subtle.timingSafeEqual ??= timingSafeEqual;

const origin = 'https://lukis.io';
function fixture() {
  const id = crypto.randomUUID(),
    path = '/api/ai/invite/' + id,
    link = new LukisLink(),
    messages = [];
  let state = { kind: 'invite', expiresAt: Date.now() + 300000 };
  const ws = {
    readyState: WebSocket.OPEN,
    deserializeAttachment: () => structuredClone(state),
    serializeAttachment: (value) => (state = structuredClone(value)),
    close: () => (ws.readyState = WebSocket.CLOSED),
    send(raw) {
      const msg = JSON.parse(raw);
      messages.push(msg);
      if (msg.type === 'tool') this.respond?.(msg);
    },
  };
  link.ctx = {
    getWebSockets: () => [ws],
    storage: {
      setAlarm: (time) => assert.equal(time, state.expiresAt),
      deleteAlarm() {},
    },
  };
  const env = {
    REQUEST_LIMIT: { limit: () => ({ success: true }) },
    PAIR_LIMIT: { limit: () => ({ success: true }) },
    LUKIS_LINK: {
      getByName(name) {
        assert.equal(name, 'invite:' + id);
        return link;
      },
    },
  };
  const request = (init, url = path) => edge.fetch(new Request(origin + url, init), env);
  const post = (args, cookie = '', headers = {}) =>
    request({
      method: 'POST',
      body: typeof args === 'string' ? args : JSON.stringify(args),
      headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
    });
  const allow = (check) => link.webSocketMessage(ws, JSON.stringify({ type: 'allow', check }));
  const join = async () => {
    const res = await post({ action: 'join' });
    assert.equal(res.status, 200);
    const header = res.headers.get('Set-Cookie');
    assert.match(header, /^lukis_invite=[0-9a-f]{64};/);
    assert.ok(header.includes('Path=' + path + ';'));
    assert.match(header, /HttpOnly; SameSite=Strict; Secure$/);
    const cookie = header.split(';')[0],
      token = cookie.split('=')[1],
      info = await res.json();
    assert.deepEqual(info, {
      status: 'awaiting_approval',
      check: state.check,
      expiresAt: state.expiresAt,
    });
    assert.match(info.check, /^\d{6}$/);
    assert.deepEqual(messages, [{ type: 'request', check: info.check }]);
    assert.equal(state.pendingHash, createHash('sha256').update(token).digest('hex'));
    assert.ok(!JSON.stringify(state).includes(token));
    return { cookie, info };
  };
  return { ws, link, path, env, messages, request, post, join, allow, state: () => state };
}

test('plain help never claims a session, editor upgrade requires same origin and known agent', async () => {
  const f = fixture();
  const help = await f.request();
  assert.equal(help.status, 200);
  assert.match(help.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(help.headers.get('Cache-Control'), 'no-store');
  assert.equal(help.headers.get('Set-Cookie'), null);
  const guide = await help.text();
  assert.match(guide, /mktemp/);
  for (const action of ['join', 'status', 'working', 'idle', 'create', 'read', 'preview', 'propose'])
    assert.ok(guide.includes('"action":"' + action + '"'));
  assert.equal((await f.request({}, f.path + '0')).status, 404);
  const upgrade = (agent, extra) =>
    f.request({ headers: { Upgrade: 'websocket', ...extra } }, f.path + '?agent=' + agent);
  assert.equal((await upgrade('codex')).status, 403);
  assert.equal((await upgrade('claude', { Origin: 'https://example.com' })).status, 403);
  assert.equal((await upgrade('unknown', { Origin: origin })).status, 400);
  // Our stand-in socket is already active, so both valid upgrades reach the duplicate guard.
  for (const agent of ['codex', 'claude'])
    assert.equal((await upgrade(agent, { Origin: origin })).status, 409);
  assert.deepEqual(f.messages, []);
});

test('single-use claim, status without access before approval, isolated cookie and immediate revoke', async () => {
  const f = fixture();
  const { cookie, info } = await f.join();
  const second = await f.post({ action: 'join' });
  assert.equal(second.status, 409);
  assert.equal(second.headers.get('Set-Cookie'), null);
  assert.deepEqual(await (await f.post({ action: 'status' }, cookie)).json(), info);
  for (const input of [{ action: 'working', target: 'draft' }, { action: 'idle' }]) {
    assert.equal((await f.post(input)).status, 401);
    assert.equal((await f.post(input, cookie)).status, 403);
  }
  assert.equal((await f.post({ action: 'read' }, cookie)).status, 403);
  assert.equal((await f.post({ action: 'read' })).status, 401);
  assert.equal(f.messages.length, 1);
  await f.allow(info.check);
  assert.deepEqual(f.messages.map((msg) => msg.type), ['request', 'authorized']);
  assert.ok(f.messages[1].expiresAt > Date.now() + 1799000);
  assert.equal(f.state().pendingHash, undefined);
  const other = fixture();
  const peer = await other.join();
  await other.allow(peer.info.check);
  assert.equal((await other.post({ action: 'status' }, cookie)).status, 401);
  assert.equal((await f.post({ action: 'read' }, peer.cookie)).status, 401);
  f.ws.respond = ({ id, name }) =>
    f.link.webSocketMessage(f.ws, JSON.stringify({ id, data: { received: name } }));
  for (const input of [
    { action: 'status' },
    { action: 'working', target: 'draft' },
    { action: 'idle' },
    { action: 'create', designs: [{ name: 'Kopi', preset: 'logo' }] },
    { action: 'working', target: 'page' },
    { action: 'read' },
    { action: 'preview', revision: 'revision', changes: { x: 300, layer: 'id' } },
    { action: 'propose', preview_id: 'preview' },
  ]) {
    const answer = await f.post(input, cookie);
    const { action, ...args } = input;
    assert.deepEqual(await answer.json(), { data: { received: action } });
    assert.deepEqual(f.messages.at(-1), { type: 'tool', id: f.messages.at(-1).id, name: action, args });
  }
  f.ws.respond = () => f.link.webSocketClose(f.ws);
  assert.equal((await f.post({ action: 'read' }, cookie)).status, 401);
  assert.equal((await f.post({ action: 'status' }, cookie)).status, 401);
  assert.equal((await f.post({ action: 'join' })).status, 410);
  assert.equal((await other.post({ action: 'join' })).status, 409);
});

test('mismatched check and expiration do not grant access', async () => {
  const f = fixture();
  const { cookie, info } = await f.join();
  await f.allow(info.check === '000000' ? '000001' : '000000');
  assert.equal((await f.post({ action: 'read' }, cookie)).status, 401);
  assert.equal(f.messages.length, 1);
  for (const allowed of [false, true]) {
    const g = fixture();
    const chat = await g.join();
    if (allowed) await g.allow(chat.info.check);
    g.state().expiresAt = Date.now() - 1;
    assert.equal((await g.post({ action: 'read' }, chat.cookie)).status, 401);
    await g.link.alarm();
    assert.equal(g.ws.readyState, WebSocket.CLOSED);
  }
});

test('bad actions, oversize input, cross-origin joins and throttled requests never reach the editor', async () => {
  const f = fixture();
  for (const input of [
    '{',
    null,
    { action: 'join', token: 'untrusted' },
    { action: 'allow' },
    { action: 'working' },
    { action: 'working', target: 'canvas' },
    { action: 'working', target: ['page'] },
    { action: 'working', target: 'draft', duration: 9000 },
    { action: 'idle', target: 'page' },
    { action: 'preview', revision: 'a', changes: { script: 'x' } },
    { action: 'preview', revision: 'a', changes: { y: 9000 } },
    { action: 'propose' },
    { action: 'create', designs: [{}, {}, {}, {}] },
    { action: 'create', designs: [null] },
    { action: 'create', designs: [{}], apply: true },
  ])
    assert.equal((await f.post(input)).status, 400);
  assert.equal((await f.post('a'.repeat(65537))).status, 413);
  const join = { action: 'join' };
  assert.equal((await f.post(join, '', { Origin: 'https://example.com' })).status, 403);
  assert.equal((await f.post(join, '', { 'Content-Type': 'text/plain' })).status, 415);
  f.env.PAIR_LIMIT.limit = () => ({ success: false });
  assert.equal((await f.post(join)).status, 429);
  f.env.REQUEST_LIMIT.limit = () => ({ success: false });
  assert.equal((await f.request()).status, 429);
  assert.deepEqual(f.messages, []);
});

test('legacy MCP authentication remains separate from chat invitations', async () => {
  const f = fixture();
  const grant = {
    clientId: 'client',
    redirect: 'https://example.com/callback',
    challenge: 'challenge',
    codeHash: 'a'.repeat(64),
  };
  const tokenHash = 'b'.repeat(64);
  assert.equal(f.link.grant({ ...grant, kind: 'invite' }), false);
  f.state().kind = 'native';
  assert.equal(f.link.join(tokenHash), null);
  assert.equal(f.link.grant({ ...grant, kind: 'native' }), true);
  assert.ok(await f.link.redeem({ ...grant, tokenHash }));
  assert.equal(f.link.join(tokenHash), null);
  assert.deepEqual(await f.link.run(tokenHash, null), { ok: true });
  assert.equal(await f.link.run('c'.repeat(64), null), null);
  assert.equal(await f.link.redeem({ ...grant, tokenHash }), null);
});

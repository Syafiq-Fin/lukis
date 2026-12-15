import { DurableObject } from 'cloudflare:workers';

// One short-lived object per editor tab. The hibernating socket holds only
// authentication metadata. Art and pending proposals live in the editor.
export class LukisLink extends DurableObject {
  pending = new Map();
  socket() {
    const [ws] = this.ctx.getWebSockets();
    if (!ws || ws.readyState !== WebSocket.OPEN) return null;
    const state = ws.deserializeAttachment();
    if (!state || Date.now() >= state.expiresAt) return null;
    return { ws, state };
  }
  async fetch(request) {
    if (
      this.ctx.getWebSockets().length ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
    )
      return new Response('Try again.', { status: 409 });
    const pair = request.headers.get('X-Lukis-Link');
    const kind = new URL(request.url).searchParams.get('kind');
    if (!pair || !['native', 'claude'].includes(kind)) return new Response(null, { status: 400 });
    const [client, ws] = Object.values(new WebSocketPair());
    const expiresAt = Date.now() + 300000;
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ kind, expiresAt });
    await this.ctx.storage.setAlarm(expiresAt);
    ws.send(JSON.stringify({ type: 'pair', pair, expiresAt }));
    return new Response(null, { status: 101, webSocket: client });
  }
  grant({ clientId, redirect, challenge, codeHash, kind }) {
    const s = this.socket();
    if (!s || s.state.kind !== kind || s.state.tokenHash || s.state.codeHash) return false;
    s.ws.serializeAttachment({
      ...s.state,
      clientId,
      redirect,
      challenge,
      codeHash,
      codeExpires: Math.min(Date.now() + 120000, s.state.expiresAt),
    });
    return true;
  }
  async redeem({ clientId, redirect, challenge, codeHash, tokenHash }) {
    const s = this.socket();
    if (
      !s ||
      !s.state.codeHash ||
      s.state.codeExpires <= Date.now() ||
      s.state.clientId !== clientId ||
      s.state.redirect !== redirect ||
      s.state.challenge !== challenge ||
      !crypto.subtle.timingSafeEqual(
        new TextEncoder().encode(s.state.codeHash),
        new TextEncoder().encode(codeHash),
      )
    )
      return null;
    const expiresAt = Date.now() + 1800000;
    // Consume the grant synchronously so two overlapping exchanges cannot succeed.
    s.ws.serializeAttachment({ tokenHash, expiresAt });
    await this.ctx.storage.setAlarm(expiresAt);
    s.ws.send(JSON.stringify({ type: 'authorized', expiresAt }));
    return { expiresAt };
  }
  async run(hash, job) {
    const s = this.socket();
    if (
      !s?.state.tokenHash ||
      !crypto.subtle.timingSafeEqual(
        new TextEncoder().encode(s.state.tokenHash),
        new TextEncoder().encode(hash),
      )
    )
      return null;
    if (!job) return { ok: true };
    if (this.pending.size >= 3)
      return { error: 'Another preview is in progress. Try again shortly.' };
    const id = crypto.randomUUID();
    return new Promise((resolve) => {
      const finish = (reply) => {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(reply);
      };
      const timer = setTimeout(
        () => finish({ error: 'Bring the Lukis tab to the front and retry.' }),
        14500,
      );
      this.pending.set(id, finish);
      try {
        s.ws.send(JSON.stringify({ type: 'tool', id, ...job }));
      } catch {
        finish(null);
      }
    });
  }
  webSocketMessage(ws, raw) {
    const current = this.socket();
    if (
      !current ||
      current.ws !== ws ||
      !current.state.tokenHash ||
      typeof raw !== 'string' ||
      raw.length > 270000
    )
      return this.stop(ws);
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.stop(ws);
    }
    if (!msg || typeof msg.id !== 'string') return this.stop(ws);
    const done = this.pending.get(msg.id);
    if (!done) return;
    done(msg.error ? { error: String(msg.error).slice(0, 260) } : { data: msg.data, png: msg.png });
  }
  stop(ws) {
    for (const finish of this.pending.values()) finish(null);
    try {
      ws.serializeAttachment(null);
      ws.close(1000, 'Link closed');
    } catch {}
  }
  async webSocketClose(ws) {
    this.stop(ws);
    await this.ctx.storage.deleteAlarm();
  }
  async webSocketError(ws) {
    this.stop(ws);
    await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    const current = this.socket();
    if (current) return this.ctx.storage.setAlarm(current.state.expiresAt);
    for (const ws of this.ctx.getWebSockets()) this.stop(ws);
  }
}

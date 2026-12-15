// node --test tests/ai-auth.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { aiAuth } from '../site/ai-auth.mjs';

const site = 'https://lukis.io',
  resource = site + '/mcp';
const web = 'https://claude.ai/api/mcp/auth_callback';
const native = 'http://127.0.0.1:42830/callback/abc-123_X';
const pair = 'ABCDEFGHJKLM',
  scope = 'design:propose',
  verifier = 'z'.repeat(67);
const sha = (s, fmt = 'hex') => createHash('sha256').update(s).digest(fmt);
const challenge = sha(verifier, 'base64url');
const form = (body, origin = site) => ({
  method: 'POST',
  headers: { Origin: origin },
  body: new URLSearchParams(body),
});
function fixture() {
  let grant, token;
  const env = {
    LUKIS_LINK: {
      getByName(id) {
        return {
          grant(v) {
            if (id !== pair || grant) return false;
            grant = v;
            return true;
          },
          redeem(v) {
            if (
              id !== pair ||
              token ||
              !grant ||
              !['codeHash', 'clientId', 'challenge', 'redirect'].every((k) => v[k] === grant[k])
            )
              return null;
            token = v.tokenHash;
            return { expiresAt: Date.now() + 1200000 };
          },
        };
      },
    },
  };
  const request = (path, init) => aiAuth(new Request(site + path, init), env);
  const register = (uris, extra = {}) =>
    request('/oauth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ redirect_uris: uris, ...extra }),
    });
  const authorize = (p) => request('/oauth/authorize?' + new URLSearchParams(p));
  const post = (args, origin) => request('/oauth/authorize', form(args, origin));
  const exchange = (args) => request('/oauth/token', form(args));
  return { request, register, authorize, post, exchange, grant: () => grant, token: () => token };
}
async function setup(redirect_uri = native) {
  const f = fixture();
  const reg = await f.register([redirect_uri], {
    grant_types: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_method: 'none',
    response_types: ['code'],
  });
  assert.equal(reg.status, 201);
  const data = await reg.json();
  assert.equal(data.token_endpoint_auth_method, 'none');
  assert.equal(data.client_secret, undefined);
  const common = { client_id: data.client_id, redirect_uri, resource };
  const auth = {
    ...common,
    response_type: 'code',
    state: 'session123',
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope,
  };
  const allow = { ...auth, pair: 'abcd-efgh-jklm', decision: 'allow' };
  return { ...f, auth, allow, common };
}
test('MCP OAuth discovery is limited to the Lukis resource and public PKCE clients', async () => {
  const f = fixture();
  assert.equal(await f.request('/editor'), null);
  for (const path of [
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/mcp',
  ]) {
    const data = await (await f.request(path)).json();
    assert.equal(data.resource, resource);
    assert.deepEqual(data.authorization_servers, [site]);
    assert.deepEqual(data.scopes_supported, [scope]);
  }
  const meta = await (await f.request('/.well-known/oauth-authorization-server')).json();
  assert.equal(meta.issuer, site);
  assert.deepEqual(meta.grant_types_supported, ['authorization_code']);
  assert.deepEqual(meta.token_endpoint_auth_methods_supported, ['none']);
  assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);
  assert.equal(meta.registration_endpoint, site + '/oauth/register');
});
for (const redirect of [
  web,
  native,
  'http://localhost:3333/callback',
  'http://[::1]:9999/finish',
]) {
  test('single-use pairing and PKCE grant for ' + redirect, async () => {
    const f = await setup(redirect);
    const consent = await f.authorize(f.auth);
    assert.equal(consent.status, 200);
    assert.equal(consent.headers.get('X-Frame-Options'), 'DENY');
    const page = await consent.text();
    assert.match(page, /id="allow"/);
    assert.match(page, /name="pair"/);
    assert(!page.includes(pair));
    assert(!f.grant());
    const allowed = await f.post(f.allow);
    assert.equal(allowed.status, 303);
    assert.equal(allowed.headers.get('Referrer-Policy'), 'no-referrer');
    const url = new URL(allowed.headers.get('location'));
    assert.equal(url.origin + url.pathname, redirect);
    assert.equal(url.searchParams.get('state'), f.auth.state);
    const code = url.searchParams.get('code');
    assert(code && !code.includes(pair));
    assert.equal(f.grant().codeHash, sha(code));
    assert.equal(f.grant().kind, redirect === web ? 'claude' : 'native');
    assert.equal((await f.post(f.allow)).status, 400);
    const request = {
      ...f.common,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    };
    for (const bad of [
      { code_verifier: 'a'.repeat(67) },
      { code: 'malformed' },
      { code: 'a'.repeat(103) },
      { resource: site + '/another' },
      { grant_type: 'refresh_token' },
      { client_secret: 'disallowed' },
      { redirect_uri: 'http://localhost:6080/callback' },
    ]) {
      assert.equal((await f.exchange({ ...request, ...bad })).status, 400);
      assert(!f.token());
    }
    const issued = await f.exchange(request);
    assert.equal(issued.status, 200);
    assert.equal(issued.headers.get('cache-control'), 'no-store');
    const token = await issued.json();
    assert.equal(sha(token.access_token), f.token());
    assert.equal(token.scope, scope);
    assert.equal(token.token_type, 'Bearer');
    assert.equal(token.refresh_token, undefined);
    assert(token.expires_in > 0 && token.expires_in <= 1200);
    assert.equal((await f.exchange(request)).status, 400);
  });
}
test('DCR refuses unsupported callback targets and unauthorized metadata', async () => {
  const f = fixture();
  for (const v of [
    'https://example.com/callback',
    'https://claude.ai.bad.example/api/mcp/auth_callback',
    web + '?extra=true',
    'http://localhost/callback',
    native + '#fragment',
    'http://user@127.0.0.1:8000/callback',
    'http://127.1:8000/callback',
    'http://localhost:3000/../oops',
    'http://localhost:3000/?extra=true',
    'http://localhost:71000/',
  ]) {
    assert.equal((await f.register([v])).status, 400);
  }
  assert.equal((await f.register([web], { grant_types: ['password'] })).status, 400);
  assert.equal((await f.register([web], { client_secret: 'fake' })).status, 400);
  assert.equal((await f.register([web], { client_name: 'X'.repeat(20000) })).status, 413);
});
test('cross-origin, no consent, invalid or mismatched credentials cannot issue a grant', async () => {
  const f = await setup();
  assert.equal((await f.post(f.allow, 'https://other.example')).status, 403);
  assert.equal(
    (await f.request('/oauth/authorize', { method: 'POST', body: new URLSearchParams(f.allow) }))
      .status,
    403,
  );
  assert.equal((await f.request('/oauth/token')).status, 405);
  assert.equal(
    (await f.request('/oauth/authorize?scope=design:propose', form(f.allow))).status,
    400,
  );
  for (const invalid of [
    { pair: 'WRONGWRONGXX' },
    { pair: '' },
    { decision: '' },
    { state: '' },
    { resource: site },
    { redirect_uri: web },
    { client_id: 'bad' },
    { scope: 'admin' },
    { code_challenge_method: 'plain' },
    { code_challenge: 'abcd' },
    { response_type: 'token' },
  ]) {
    assert.equal((await f.post({ ...f.allow, ...invalid })).status, 400);
  }
  assert.equal((await f.authorize(f.allow)).status, 400);
  assert.equal(
    (await f.request('/oauth/authorize?' + new URLSearchParams(f.auth) + '&scope=admin')).status,
    400,
  );
  const escaped = await f.authorize({ ...f.auth, state: '"><script>test()</script>' });
  assert(!(await escaped.text()).includes('<script>'));
  const denied = await f.post({ ...f.auth, decision: 'deny' });
  assert.equal(denied.status, 303);
  assert.equal(new URL(denied.headers.get('location')).searchParams.get('error'), 'access_denied');
  assert(!f.grant());
});

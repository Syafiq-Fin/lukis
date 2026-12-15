// One resource, public OAuth clients, PKCE only. No provider keys, redirects to
// arbitrary websites, client metadata fetches or ambient account cookies.
const SCOPE = 'design:propose';
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const PRM = '/.well-known/oauth-protected-resource';
const ASM = '/.well-known/oauth-authorization-server';
const REGISTER = '/oauth/register',
  AUTHORIZE = '/oauth/authorize',
  TOKEN = '/oauth/token';
const FORM = 'application/x-www-form-urlencoded';
const MAX = 16384;
const SAFE = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};
const json = (v, status = 200) => Response.json(v, { status, headers: SAFE });
const error = (error, status = 400) => json({ error }, status);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const base64url = (s) => btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const digest = async (s) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const hash = async (s) => hex(await digest(s));

class Invalid extends Error {
  constructor(reason = 'invalid_request', status = 400) {
    super(reason);
    this.status = status;
  }
}
function check(ok, reason, status) {
  if (!ok) throw new Invalid(reason, status);
}
function unique(params) {
  const keys = [...params.keys()];
  check(new Set(keys).size === keys.length && keys.length <= 32);
  return Object.fromEntries(params);
}
async function read(request, type) {
  check(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === type);
  check(request.body);
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let count = 0,
    content = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.byteLength;
    if (count > MAX) {
      await reader.cancel();
      throw new Invalid('invalid_request', 413);
    }
    content += decoder.decode(value, { stream: true });
  }
  content += decoder.decode();
  if (type === FORM) return unique(new URLSearchParams(content));
  let data;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Invalid();
  }
  check(data && typeof data === 'object' && !Array.isArray(data));
  return data;
}
function callback(uri) {
  if (uri === CLAUDE) return true;
  if (
    typeof uri !== 'string' ||
    uri.length > 300 ||
    !/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):[1-9]\d{0,4}\/[A-Za-z0-9._~/-]*$/.test(uri)
  )
    return false;
  try {
    const u = new URL(uri);
    return u.href === uri && !!u.port;
  } catch {
    return false;
  }
}
// DCR is public and stateless. The exact redirect set is the registration.
// Re-check the allowlist on every request. Never use client IDs as identity.
function clientId(origin, uris) {
  check(
    Array.isArray(uris) &&
      uris.length > 0 &&
      uris.length <= 6 &&
      uris.every(callback) &&
      new Set(uris).size === uris.length,
    'invalid_redirect_uri',
  );
  return 'lukis1.' + base64url(JSON.stringify([origin, uris]));
}
function registration(origin, data) {
  const id = clientId(origin, data.redirect_uris);
  check(
    !data.client_secret &&
      !data.software_statement &&
      (!data.grant_types ||
        (Array.isArray(data.grant_types) && data.grant_types.includes('authorization_code'))) &&
      (!data.response_types ||
        (Array.isArray(data.response_types) && data.response_types.includes('code'))),
    'invalid_client_metadata',
  );
  return json(
    {
      client_id: id,
      redirect_uris: data.redirect_uris,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: SCOPE,
    },
    201,
  );
}
function validateClient(origin, p) {
  let uris;
  try {
    check(/^lukis1\.[A-Za-z0-9_-]{1,3000}$/.test(p.client_id));
    const payload = p.client_id.slice(7).replaceAll('-', '+').replaceAll('_', '/');
    uris = JSON.parse(atob(payload))[1];
    check(clientId(origin, uris) === p.client_id);
  } catch {
    throw new Invalid('invalid_client');
  }
  check(callback(p.redirect_uri) && uris.includes(p.redirect_uri));
  check(!('client_secret' in p) && !('client_assertion' in p));
  check(p.resource === origin + '/mcp', 'invalid_target');
  check(p.scope === undefined || p.scope === SCOPE, 'invalid_scope');
  return { clientId: p.client_id, redirect: p.redirect_uri };
}
function validateRequest(origin, p) {
  const client = validateClient(origin, p);
  check(p.response_type === 'code', 'unsupported_response_type');
  check(!p.response_mode || p.response_mode === 'query');
  check(!('request' in p) && !('request_uri' in p));
  check(p.code_challenge_method === 'S256' && /^[a-zA-Z0-9_-]{43}$/.test(p.code_challenge));
  check(
    typeof p.state === 'string' &&
      p.state.length > 0 &&
      p.state.length <= 2048 &&
      !/[\x00-\x1f\x7f]/.test(p.state),
  );
  return {
    ...client,
    challenge: p.code_challenge,
    kind: p.redirect_uri === CLAUDE ? 'claude' : 'native',
  };
}
function redirect(p, params) {
  const url = new URL(p.redirect_uri);
  url.search = new URLSearchParams({ ...params, state: p.state }).toString();
  return new Response(null, { status: 303, headers: { ...SAFE, Location: url.href } });
}
async function approve(request, env, origin) {
  const p = await read(request, FORM);
  const client = validateRequest(origin, p);
  if (p.decision === 'deny') return redirect(p, { error: 'access_denied' });
  check(p.decision === 'allow');
  const pair = (p.pair ?? '').replace(/[ \t-]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{12}$/.test(pair)) return consent(p, true);
  // Carry the DO routing identifier only inside the opaque code after grant()
  // atomically consumes the pairing credential. The code is also PKCE-bound.
  const code = base64url(pair + '.' + random());
  const ok = await env.LUKIS_LINK.getByName(pair).grant({ ...client, codeHash: await hash(code) });
  if (!ok) return consent(p, true);
  return redirect(p, { code });
}
async function exchange(request, env, origin) {
  const p = await read(request, FORM);
  check(p.grant_type === 'authorization_code', 'unsupported_grant_type');
  const client = validateClient(origin, p);
  check(
    /^[a-zA-Z0-9._~-]{43,128}$/.test(p.code_verifier) && /^[A-Za-z0-9_-]{103}$/.test(p.code),
    'invalid_grant',
  );
  const decoded = atob(p.code.replaceAll('-', '+').replaceAll('_', '/'));
  check(
    /^[A-Z0-9]{12}\.[0-9a-f]{64}$/.test(decoded) && base64url(decoded) === p.code,
    'invalid_grant',
  );
  const pair = decoded.slice(0, 12);
  const token = pair + '.' + random();
  const challenge = base64url(String.fromCharCode(...(await digest(p.code_verifier))));
  const grant = await env.LUKIS_LINK.getByName(pair).redeem({
    ...client,
    challenge,
    codeHash: await hash(p.code),
    tokenHash: await hash(token),
  });
  const ttl = Math.min(1800, Math.floor((grant?.expiresAt - Date.now()) / 1000));
  check(Number.isFinite(ttl) && ttl > 0, 'invalid_grant');
  return json({ access_token: token, token_type: 'Bearer', expires_in: ttl, scope: SCOPE });
}
export async function aiAuth(request, env) {
  const url = new URL(request.url);
  const { origin, pathname: path } = url;
  const discovery = path === PRM || path === PRM + '/mcp' || path === ASM;
  if (!discovery && ![REGISTER, AUTHORIZE, TOKEN].includes(path)) return null;
  try {
    check(url.search.length <= MAX);
    const allowed = discovery ? ['GET', 'HEAD'] : path === AUTHORIZE ? ['GET', 'POST'] : ['POST'];
    if (!allowed.includes(request.method))
      return new Response(null, { status: 405, headers: { ...SAFE, Allow: allowed.join(', ') } });
    const post = request.method === 'POST';
    const source = request.headers.get('origin');
    // Authorization GET is a top-level cross-site navigation. The decision
    // itself may only come from the Lukis form and requires the editor code.
    if (path === AUTHORIZE && post) {
      check(
        source === origin && ['same-origin', null].includes(request.headers.get('sec-fetch-site')),
        'invalid_request',
        403,
      );
    } else if (source !== null) check(source === origin, 'invalid_request', 403);
    check(!post || url.search === '');
    if (discovery) {
      const metadata =
        path === ASM
          ? {
              issuer: origin,
              authorization_endpoint: origin + AUTHORIZE,
              token_endpoint: origin + TOKEN,
              registration_endpoint: origin + REGISTER,
              scopes_supported: [SCOPE],
              response_types_supported: ['code'],
              response_modes_supported: ['query'],
              code_challenge_methods_supported: ['S256'],
              token_endpoint_auth_methods_supported: ['none'],
              grant_types_supported: ['authorization_code'],
            }
          : {
              resource: origin + '/mcp',
              authorization_servers: [origin],
              scopes_supported: [SCOPE],
              resource_name: 'Lukis',
              bearer_methods_supported: ['header'],
            };
      return request.method === 'HEAD'
        ? new Response(null, { headers: { ...SAFE, 'Content-Type': 'application/json' } })
        : json(metadata);
    }
    if (path === REGISTER) return registration(origin, await read(request, 'application/json'));
    if (path === TOKEN) return await exchange(request, env, origin);
    if (post) return await approve(request, env, origin);
    const p = unique(url.searchParams);
    check(!('pair' in p) && !('decision' in p));
    validateRequest(origin, p);
    return consent(p);
  } catch (e) {
    return e instanceof Invalid
      ? error(e.message, e.status)
      : error('temporarily_unavailable', 503);
  }
}

const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
function consent(p, invalid = false) {
  const dest = new URL(p.redirect_uri);
  const app = p.redirect_uri === CLAUDE ? 'Claude' : 'a local app';
  const keep = [
    'response_type',
    'redirect_uri',
    'client_id',
    'code_challenge',
    'code_challenge_method',
    'scope',
    'state',
    'resource',
  ]
    .filter((k) => p[k] !== undefined)
    .map((k) => '<input type="hidden" name="' + k + '" value="' + escape(p[k]) + '">')
    .join('');
  const headers = {
    ...SAFE,
    'Content-Type': 'text/html; charset=utf-8',
    // Keep the same-origin form POST Origin intact, disclose nothing cross-origin.
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy':
      SAFE['Content-Security-Policy'] +
      "; style-src 'unsafe-inline'; form-action 'self' " +
      dest.origin,
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect to Lukis</title>
<style>
*{box-sizing:border-box}
:root{font-family:"DM Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#10372e;background:#fff6df}
body{margin:0;display:grid;min-height:100svh;place-items:center;padding:24px 14px}
main{width:min(100%,460px);padding:clamp(22px,6vw,36px);background:#fffdf5;border-radius:16px;border:1px solid #d9d8c7;box-shadow:0 6px 24px #22222e08}
header{display:flex;align-items:center;gap:6px;font-size:22px;letter-spacing:-.05em;font-weight:750;margin-bottom:26px}
svg{width:29px;color:#d23712}
h1{font-size:clamp(23px,6vw,29px);line-height:1.17;letter-spacing:-.04em;margin:0}
p{font-size:15px;line-height:1.5;margin:12px 0 20px}
label,button{font-size:15px;font-weight:650}
input{width:100%;font:600 19px/1.3 ui-monospace,monospace;border:1px solid #b9bdab;border-radius:8px;margin:9px 0;padding:13px;letter-spacing:.06em;text-transform:uppercase;color:inherit}
input::placeholder{color:#53695d;font-weight:400}
small{display:block;color:#4c6056;font-size:13px;line-height:1.5}
footer{font-size:12px;line-height:1.6;color:#4c6056;margin-top:20px;overflow-wrap:anywhere}
footer b{color:#10372e;font-family:ui-monospace,monospace;font-weight:500}
nav{display:flex;gap:10px;margin-top:24px}
button{cursor:pointer;border-radius:8px;background:#00624d;border:1px solid #00624d;color:white;padding:12px 14px;min-height:46px;flex:2}
button:hover{background:#004b3a}
button.secondary{background:#fff;border-color:#b9bdab;color:#10372e;flex:1;order:-1}
button.secondary:hover{background:#fff6df}
:focus-visible{outline:3px solid #00624d;outline-offset:3px}
[role=alert]{color:#ac233b;margin-bottom:8px}
a{color:#00624d}
</style></head>
<body><main>
<header><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M2 22 12 4a7 7 0 0 1 12 7l-9 15A7 7 0 1 1 2 22ZM17 30l8-14c3-5 12-1 9 5l-4 8Q26 35 17 30Z"/></svg>Lukis</header>
<h1>Connect ${app}?</h1>
<p>For up to 30 minutes, ${app} can read the design details you selected, see previews and propose changes. You decide what to apply in Lukis.</p>
<form action="/oauth/authorize" method="post" autocomplete="off">${keep}
<label for="pair">Pairing code</label>
<input type="text" id="pair" name="pair" placeholder="ABCD-EFGH-JKLM" autocapitalize="characters" spellcheck="false"
maxlength="24" required aria-describedby="hint${invalid ? ' retry' : ''}"${invalid ? ' aria-invalid="true"' : ''}>
${invalid ? '<small id="retry" role="alert">That code could not be used. Check your app choice in Lukis and try a fresh code.</small>' : ''}
<small id="hint">Open <a href="/editor" target="_blank" rel="noopener noreferrer">Lukis</a>, select your design and choose <strong>Connect AI</strong>. Enter the code here within five minutes. Keep the editor open.</small>
<nav aria-label="Permission">
<button name="decision" value="allow" id="allow">Allow access</button>
<button name="decision" value="deny" class="secondary" formnovalidate>Cancel</button>
</nav></form>
<footer>Return to <b>${escape(dest.host)}</b><br>Only continue if you started this connection yourself. You can disconnect in the editor at any time.</footer>
</main></body></html>`,
    { headers, status: invalid ? 400 : 200 },
  );
}

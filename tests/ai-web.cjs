// Run with Playwright against Wrangler e.g. LUKIS_TEST_ORIGIN=http://127.0.0.1:18289.
// Uses only ephemeral in-memory PKCE transactions and a local sample project.
// Callback URLs are fulfilled in Chromium before they can reach a listener.
const { chromium } = require('playwright');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const out = 'proof/adapter/web';
const origin = new URL(process.env.LUKIS_TEST_ORIGIN || 'http://127.0.0.1:18289').origin;
const endpoint = origin + '/mcp';
const loopback = 'http://127.0.0.1:43193/callback';
const claudeCallback = 'https://claude.ai/api/mcp/auth_callback';
const version = '2025-11-25';
let stage = 'start',
  id = 1;
const report = [];
function check(value, description) {
  if (!value) {
    stage += ' / ' + description;
    throw Error('Unexpected response');
  }
}
function mark(label) {
  stage = label;
}
async function request(path, init = {}, expected = 200) {
  const res = await fetch(origin + path, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
  });
  check(res.status === expected, 'expected HTTP ' + expected + ', received ' + res.status);
  return res;
}

async function connect(context, page, pair, capture, callback) {
  mark('Discover authorization server');
  const prv = await (await request('/.well-known/oauth-protected-resource/mcp')).json();
  const as = await (await request('/.well-known/oauth-authorization-server')).json();
  check(
    prv.resource === endpoint &&
      prv.authorization_servers.includes(origin) &&
      as.issuer === origin &&
      as.code_challenge_methods_supported.includes('S256'),
    'discovery',
  );
  mark('Register a public client');
  const reg = await (
    await request(
      '/oauth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Lukis smoke test',
          redirect_uris: [callback],
          token_endpoint_auth_method: 'none',
          grant_types: ['authorization_code'],
          response_types: ['code'],
        }),
      },
      201,
    )
  ).json();
  check(typeof reg.client_id === 'string' && !reg.client_secret, 'public registration');
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const shared = { client_id: reg.client_id, redirect_uri: callback, resource: endpoint };
  const params = new URLSearchParams({
    ...shared,
    state,
    response_type: 'code',
    scope: 'design:propose',
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  mark('Authorize in a new browser tab');
  const consent = await context.newPage();
  const receive = Promise.withResolvers();
  await consent.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    if (u.pathname !== '/oauth/authorize' || route.request().method() !== 'POST')
      return route.continue();
    // Intercept the browser's actual form submission. Playwright normally follows
    // a redirect without invoking route handlers for the second URL. Stop at the
    // first 303 so a callback code cannot leave this isolated test process.
    const reply = await route.fetch({ maxRedirects: 0 });
    const location = reply.headers().location;
    const dest = location ? new URL(location) : null;
    const valid = reply.status() === 303 && dest && dest.origin + dest.pathname === callback;
    receive.resolve({ query: valid ? dest.searchParams : null, status: reply.status() });
    await route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: 'Received. You can close this tab.',
    });
  });
  await consent.goto(origin + '/oauth/authorize?' + params);
  await consent.waitForSelector('#pair');
  if (capture)
    await consent.screenshot({
      path: out + '/consent.png',
      animations: 'disabled',
      mask: [consent.locator('#pair')],
    });
  await consent.fill('#pair', pair);
  await consent.click('#allow');
  mark('Receive OAuth callback');
  const { query, status } = await Promise.race([
    receive.promise,
    consent.waitForTimeout(5000).then(() => ({ status: 0 })),
  ]);
  check(query, 'form status ' + status);
  check(query.get('state') === state && query.get('code'), 'code and state');
  await consent.close();
  await page.bringToFront();
  mark('Exchange authorization code with S256');
  const token = await (
    await request('/oauth/token', {
      method: 'POST',
      body: new URLSearchParams({
        ...shared,
        grant_type: 'authorization_code',
        code: query.get('code'),
        code_verifier: verifier,
      }),
    })
  ).json();
  check(
    token.token_type === 'Bearer' && token.expires_in > 0 && token.expires_in <= 1800,
    'short-lived access token',
  );
  await page.waitForSelector('#aiPanel[data-state="authorized"]');
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: 'Bearer ' + token.access_token,
    'MCP-Protocol-Version': version,
  };
  function post(method, params = {}, notify = false) {
    return {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', ...(notify ? {} : { id: ++id }), method, params }),
    };
  }
  async function rpc(method, params = {}) {
    const result = await (await request('/mcp', post(method, params))).json();
    check(result.jsonrpc === '2.0' && result.id === id && result.result, 'RPC ' + method);
    return result.result;
  }
  mark('Initialize MCP and discover tools');
  const hello = await rpc('initialize', {
    protocolVersion: version,
    clientInfo: { name: 'lukis-test', version: '1' },
    capabilities: {},
  });
  check(hello.protocolVersion === version, 'protocol version');
  await request('/mcp', post('notifications/initialized', {}, true), 202);
  const tools = await rpc('tools/list');
  for (const name of ['lukis_get_selection', 'lukis_preview', 'lukis_propose', 'lukis_status'])
    check(
      tools.tools.some((t) => t.name === name),
      'tool ' + name,
    );
  check(
    (await page.locator('#aiPanel').getAttribute('data-state')) === 'authorized',
    'no premature connection',
  );
  return {
    async call(name, args = {}, fail = false) {
      const res = await rpc('tools/call', { name, arguments: args });
      check(res.isError === fail, 'tool ' + name + ' rejection=' + fail);
      if (fail) return;
      check(res.structuredContent && res.content[0]?.type === 'text', 'structured response');
      return { ...res.structuredContent, image: res.content.find((v) => v.type === 'image') };
    },
    async revoked() {
      for (let tryN = 0; tryN < 12; tryN++) {
        const res = await fetch(endpoint, {
          ...post('ping'),
          redirect: 'manual',
          signal: AbortSignal.timeout(5000),
        });
        if (res.status === 401) return;
        check(res.status === 200, 'revocation response');
        await new Promise((r) => setTimeout(r, 100));
      }
      check(false, 'revoked access must return 401');
    },
  };
}

async function exercise(browser, mode) {
  const capture = mode === 'discard';
  const web = mode === 'apply',
    pageOnly = mode === 'stale';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(10000);
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', () => errors.push('error'));
  async function shot(name) {
    await p.screenshot({
      path: out + '/' + name + '.png',
      animations: 'disabled',
      mask: [p.locator('#aiPair')],
      maskColor: '#6544de',
    });
    check(
      await p.evaluate(() =>
        ['modal', 'dialogBody', 'aiPanel', 'projectReview'].every((k) => {
          const el = document.getElementById(k);
          return !el || el.clientWidth + 2 >= el.scrollWidth;
        }),
      ),
      'responsive panel',
    );
  }
  try {
    mark(mode + ' / open the editor');
    await p.goto(origin + '/editor#connect');
    await p.waitForSelector('#aiPanel');
    const before = await p.evaluate(() => serializeProject());
    async function checkArtboards(expected) {
      const previews = p.locator('#aiArtboards img');
      check((await previews.count()) === expected, 'scope preview count');
      await previews.evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
      check(await previews.evaluateAll((imgs) => imgs.every((img) =>
        img.src.startsWith('blob:') && img.naturalWidth > 0)), 'local artboards');
    }
    await checkArtboards(1);
    const original = await p.evaluate(() => ({ id: key(), price: row().price_myr }));
    const price = original.price === '10.90' ? '9.90' : '10.90';
    if (capture) {
      await shot('setup');
      await p.setViewportSize({ width: 390, height: 844 });
      await shot('mobile');
      await p.setViewportSize({ width: 1440, height: 960 });
    }
    mark(mode + ' / share linked designs');
    if (web) await p.click('#ai-claude');
    if (pageOnly) await p.click('#ai-code');
    if (!pageOnly) await p.click('#aiProduct');
    await checkArtboards(pageOnly ? 1 : 6);
    const previewIds = await p.locator('#aiArtboards img').evaluateAll((imgs) =>
      imgs.map((img) => img.alt));
    check(await p.evaluate(() => serializeProject()) === before, 'preview keeps project intact');
    await p.click('#aiStart');
    await p.waitForSelector('#aiPair');
    await p.waitForFunction(() =>
      /[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/.test(document.querySelector('#aiPair')?.textContent),
    );
    const pair = (await p.textContent('#aiPair')).match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/)[0];
    if (capture) await shot('pairing');
    if (web) {
      await p.setViewportSize({ width: 390, height: 844 });
      await shot('claude-mobile');
      await p.setViewportSize({ width: 1440, height: 960 });
    }
    const client = await connect(context, p, pair, capture, web ? claudeCallback : loopback);
    mark(mode + ' / inspect selection');
    const selection = await client.call('lukis_get_selection');
    check(JSON.stringify(previewIds) === JSON.stringify(selection.ids), 'preview matches grant');
    check(
      selection.design === original.id &&
        selection.scope === (pageOnly ? 'page' : 'product') &&
        selection.ids?.length === (pageOnly ? 1 : 6) &&
        selection.revision &&
        (pageOnly
          ? Object.keys(selection.linked).length === 0
          : selection.linked?.price_myr === original.price),
      'allowed scope',
    );
    await p.waitForSelector('#aiPanel[data-state="connected"]');
    if (capture) await shot('connected');
    const preview = (changes) =>
      client.call('lukis_preview', { revision: selection.revision, changes });
    const propose = (o, fail) => client.call('lukis_propose', { preview_id: o.preview_id }, fail);
    mark(mode + ' / preview changes');
    const old = await preview({ bg: '#DEEFDE' });
    check(old.changed?.length === 1, 'page-only preview');
    if (pageOnly)
      await client.call(
        'lukis_preview',
        { revision: selection.revision, changes: { price_myr: price } },
        true,
      );
    const next = await preview(pageOnly ? { bg: '#F6DAEE' } : { price_myr: price });
    check(
      next.preview_id &&
        next.changed?.length === (pageOnly ? 1 : 6) &&
        next.changed.every((k) => selection.ids.includes(k)) &&
        Array.isArray(next.cleared),
      'affected designs',
    );
    const image = next.image;
    check(
      image?.mimeType === 'image/png' &&
        Buffer.from(image.data, 'base64').readUInt32BE(0) === 0x89504e47,
      'real PNG',
    );
    if (capture) fs.writeFileSync(out + '/preview.png', Buffer.from(image.data, 'base64'));
    check((await p.evaluate(() => serializeProject())) === before, 'no edit before approval');
    if (mode === 'stale') {
      mark('Stale draft');
      await p.keyboard.press('Escape');
      await p.evaluate(() => edit(() => (doc.name = 'Newer local draft')));
      const newer = await p.evaluate(() => serializeProject());
      check(before !== newer, 'real local edit');
      await propose(next, true);
      check((await p.evaluate(() => serializeProject())) === newer, 'keep newer draft');
      const paused = await client.call('lukis_status');
      check(!paused.current, 'paused after manual edit');
      await p.click('#connectAI');
      await p.click('#aiRenew');
      const newerSelection = await client.call('lukis_get_selection');
      check(newerSelection.revision !== selection.revision, 'renewed revision');
      await client.call(
        'lukis_preview',
        { revision: selection.revision, changes: { bg: '#334455' } },
        true,
      );
      await p.click('#aiDisconnect');
      await client.revoked();
    } else {
      mark(mode + ' / reject replaced preview');
      await propose(old, true);
      mark(mode + ' / present proposal');
      const status = await propose(next);
      check(status.status === 'pending', 'pending proposal');
      check(
        (await p.evaluate(() => serializeProject())) === before,
        'proposal never applies directly',
      );
      await p.waitForSelector('#aiReview');
      if (capture) await shot('pending');
      await p.click('#aiReview');
      await p.waitForSelector('#aiApply:enabled');
      if (capture) await shot('review');
      mark(mode + ' / human decision');
      await p.click(mode === 'apply' ? '#aiApply' : '#aiDiscard');
      await p.waitForSelector('#projectReview', { state: 'hidden' });
      const decision = await client.call('lukis_status');
      check(
        decision.status === (mode === 'apply' ? 'applied' : 'discarded'),
        'human decision reported',
      );
      if (mode === 'apply') {
        check((await p.evaluate(() => row().price_myr)) === price, 'real price update');
        if (await p.locator('#modal').isVisible()) await p.keyboard.press('Escape');
        await p.click('#undo');
        check((await p.evaluate(() => serializeProject())) === before, 'one-step undo');
      } else {
        check((await p.evaluate(() => serializeProject())) === before, 'discard leaves original');
        mark(mode + ' / revoke access');
        if (!(await p.locator('#aiDisconnect').isVisible())) {
          if (await p.locator('#modal').isVisible()) await p.keyboard.press('Escape');
          await p.click('#connectAI');
        }
        await p.click('#aiDisconnect');
        await client.revoked();
      }
    }
    check(errors.length === 0, 'no editor errors');
    report.push({
      mode,
      client: web ? 'Claude web' : pageOnly ? 'Claude Code' : 'Codex',
      design: original.id,
      changed: next.changed.length,
      scope: selection.scope,
      png: true,
    });
  } finally {
    await context.close();
  }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    await request('/mcp', { method: 'POST' }, 401);
    for (const mode of ['discard', 'apply', 'stale']) await exercise(browser, mode);
    fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
    console.log('Lukis browser and HTTP MCP checks passed.', report);
  } finally {
    await browser.close();
  }
})().catch(() => {
  // Playwright errors may contain filled values or callback query parameters.
  // Deliberately emit only high-level stage names and assertion labels.
  console.error('Lukis web connector check failed at', stage);
  process.exitCode = 1;
});

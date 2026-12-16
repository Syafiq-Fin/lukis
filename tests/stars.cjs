const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const repo = 'example/project';
const url = 'https://github.com/' + repo;
const site = 'https://example.test/';
const endpoint = site + 'api/github-stars?v=3';
async function workerTests() {
  // Node has no Workers runtime. Only the unrelated AI route needs a Durable Object.
  const hooks = require('node:module').registerHooks({
    resolve(name, context, next) {
      if (name === 'cloudflare:workers')
        return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {}' };
      return next(name, context);
    },
  });
  const { default: worker } = await import('../site/edge.mjs').finally(() => hooks.deregister());
  const saved = global.fetch;
  const entries = new Map();
  const ctx = { waitUntil: (promise) => promise };
  global.caches = {
    default: {
      delete: async (key) => entries.delete(key.url),
      match: async (key) => entries.get(key.url)?.clone(),
      put: async (key, value) => entries.set(key.url, value),
    },
  };
  const request = (slug = repo, method = 'GET') =>
    worker.fetch(
      new Request(endpoint + '&name=ignored', { method }),
      { LUKIS_PUBLIC_REPO: slug },
      ctx,
    );
  let hits = 0;
  try {
    assert.equal((await request('')).status, 404);
    assert.equal((await request(repo, 'POST')).status, 405);
    for (const value of [0, 1, 1256, -1, '354', null, 'bad', 'private', 'foreign', 'timeout']) {
      entries.clear();
      hits = 0;
      global.fetch = async (target, init) => {
        hits++;
        assert.equal(target, hits === 1 ? 'https://api.github.com/repos/' + repo : url);
        assert.equal(init.redirect, 'manual');
        assert.equal(init.headers.Authorization, undefined);
        if (value === 'timeout') throw Error('unavailable');
        if (value === 'bad') return new Response('throttled', { status: 403 });
        return Response.json({
          html_url: value === 'foreign' ? 'https://example.net/' : url,
          private: value === 'private',
          stargazers_count:
            typeof value === 'string' && ['private', 'foreign'].includes(value) ? 4 : value,
        });
      };
      const result = await request();
      const ok = Number.isSafeInteger(value) && value >= 0;
      assert.equal(result.status, ok ? 200 : 204);
      assert.equal(result.headers.get('Cache-Control'), 'no-store');
      if (ok) assert.deepEqual(await result.json(), { url, stars: value });
      assert.equal((await request(repo, 'HEAD')).body, null);
      assert.equal(hits, ['bad', 'timeout'].includes(value) ? 2 : 1);
    }
    // Quota exhaustion or a timeout may affect the API but leave the public
    // repository page available. Never read totals from unrelated page text.
    const page = (
      count,
      { name = 'project', isPublic = true, path = '/' + repo + '/stargazers' } = {},
    ) => {
      const payload = {
        codeViewLayoutRoute: {
          repo: { name, ownerLogin: 'example', public: isPublic, private: !isPublic },
        },
        sidebarAbout: { stargazerCount: count, stargazersPath: path },
      };
      return new Response(
        '<p>123 stars</p><script type="application/json" data-target="react-app.embeddedData">' +
          JSON.stringify({ payload }) +
          '</script>',
      );
    };
    for (const [html, expected] of [
      [page(0), 0],
      [page(12), 12],
      [page(7, { name: 'other' }), null],
      [page(3, { isPublic: false }), null],
      [page(9, { path: '/other/stargazers' }), null],
      [page(-1), null],
      [page('13'), null],
      [new Response('unavailable'), null],
    ]) {
      entries.clear();
      const calls = [];
      global.fetch = async (target, init) => {
        calls.push([target, init.redirect, Object.keys(init.headers).sort()]);
        return target === url ? html : new Response(null, { status: 429 });
      };
      const response = await request();
      assert.deepEqual(
        calls,
        ['https://api.github.com/repos/' + repo, url].map((target) => [
          target,
          'manual',
          ['Accept', 'User-Agent'],
        ]),
      );
      assert.equal(response.status, expected === null ? 204 : 200);
      if (expected !== null) assert.deepEqual(await response.json(), { url, stars: expected });
    }
    entries.clear();
    global.fetch = async () =>
      Response.json({ html_url: url, private: false, stargazers_count: 9 });
    assert.equal((await (await request()).json()).stars, 9);
    const fresh = [...entries.keys()].find((key) => !key.endsWith('&last=1'));
    const backup = fresh + '&last=1';
    assert.equal(entries.get(fresh).headers.get('Cache-Control'), 'public, max-age=900');
    const original = entries.get(backup);
    assert.equal(original.headers.get('Cache-Control'), 'public, max-age=86400');
    entries.delete(fresh);
    global.fetch = async () => {
      throw Error('offline');
    };
    assert.equal((await (await request()).json()).stars, 9);
    assert.equal(entries.get(fresh).headers.get('Cache-Control'), 'public, max-age=120');
    assert.equal(entries.get(backup), original);
    assert.equal((await request('other/repo')).status, 204);
    entries.delete(fresh);
    global.fetch = async () => new Response(null, { status: 404 });
    assert.equal((await request()).status, 204);
    assert(!entries.has(backup));
  } finally {
    global.fetch = saved;
    delete global.caches;
  }
}

async function browserTests() {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ reducedMotion: 'reduce' });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    // A local-only GitHub target exercises the public Worker path without external requests.
    const html = fs
      .readFileSync('dist/index.html', 'utf8')
      .replace(/<a id="github-star"[^>]*>/, '<a id="github-star" data-live href="' + url + '">')
      .replace("default-src 'none';", "default-src 'none'; connect-src 'self';");
    let total;
    await p.route('**/*', (r) => {
      const path = r.request().url();
      if (path === site) return r.fulfill({ contentType: 'text/html', body: html });
      if (path === endpoint)
        return total === null
          ? r.fulfill({ status: 204 })
          : r.fulfill({ json: { url, stars: total } });
      errors.push(path);
      return r.abort();
    });
    for (total of [null, 0, 1, 1287, 999999]) {
      const loaded = p.waitForResponse(endpoint);
      await p.goto(site);
      await loaded;
      await p.evaluate(() => document.fonts.ready);
      const star = p.getByRole('link', { name: /Star (Lukis )?on GitHub/ });
      assert.equal(await star.getAttribute('href'), url);
      for (const icon of ['.star-icon', '.github-mark']) {
        const glyph = star.locator(icon);
        assert.equal(await glyph.getAttribute('aria-hidden'), 'true');
        assert(await glyph.isVisible());
      }
      const count = p.locator('#star-count');
      await count.waitFor({ state: total === null ? 'hidden' : 'visible' });
      if (total === 1287) assert.equal(await count.textContent(), '1.3K');
      if (total === 0) assert.equal(await count.textContent(), '0');
      if (total !== null)
        assert.match(
          await star.getAttribute('aria-label'),
          new RegExp(total.toLocaleString('en') + ' star'),
        );
      for (const width of [320, 375, 389, 390, 414, 480, 481, 768, 960, 1024, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        const box = await star.boundingBox();
        assert(box.x >= 0 && box.x + box.width <= width && box.height >= 44);
        const label = await p.locator('.studio-label').boundingBox();
        assert(Math.abs(label.y + label.height / 2 - box.y - box.height / 2) < 2);
        assert(
          await star.evaluate((a) => {
            const r = a.getBoundingClientRect();
            return (
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('a') === a
            );
          }),
        );
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
(async () => {
  await workerTests();
  await browserTests();
  console.log(
    'GitHub star badge passed. API, fallback, cache expiry, zero, one, large totals, privacy and 11 widths.',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

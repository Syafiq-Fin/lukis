const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const repo = 'example/project';
const url = 'https://github.com/' + repo;
const site = 'https://example.test/';
const endpoint = site + 'api/github-stars?v=2';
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
      match: async (key) => entries.get(key.url)?.clone(),
      put: async (key, value) => entries.set(key.url, value),
    },
  };
  const request = (slug = repo, method = 'GET') =>
    worker.fetch(new Request(endpoint + '&name=ignored', { method }), { LUKIS_PUBLIC_REPO: slug }, ctx);
  let hits = 0;
  try {
    assert.equal((await request('')).status, 404);
    assert.equal((await request(repo, 'POST')).status, 405);
    for (const value of [0, 1, 1256, -1, '354', null, 'bad', 'private', 'foreign', 'timeout']) {
      entries.clear();
      hits = 0;
      global.fetch = async (target, init) => {
        hits++;
        assert.equal(target, 'https://api.github.com/repos/' + repo);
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
      assert.equal(hits, 1);
    }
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
        return total === null ? r.fulfill({ status: 204 }) : r.fulfill({ json: { url, stars: total } });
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
      await count.waitFor({ state: total ? 'visible' : 'hidden' });
      if (total === 1287) assert.equal(await count.textContent(), '1.3K');
      if (total)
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
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('a') === a;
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
    'GitHub star badge passed. Cache, zero, one, large totals, failure, privacy and 11 widths.',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

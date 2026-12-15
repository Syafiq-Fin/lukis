// Against a local Worker only. Two independent HTTP clients, no account required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin = new URL(process.env.LUKIS_TEST_ORIGIN || 'http://127.0.0.1:18951').origin;
assert(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const out = 'proof/invitations';
fs.mkdirSync(out, { recursive: true });
const agent = async (p) => {
  const prompt = await p.inputValue('#chatPrompt');
  const url = prompt.match(/https?:\/\/[^\s]+/)[0];
  assert(url.startsWith(origin + '/api/ai/invite/'));
  const instructions = await (await fetch(url)).text();
  assert.match(instructions, /action":"create/);
  let cookie;
  async function call(action, args = {}, http = 200) {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ action, ...args }),
    });
    assert.equal(r.status, http, action + ' status ' + r.status);
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return r.json();
  }
  return call;
};
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const mobile of [false, true]) {
      const ctx = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 930 },
        reducedMotion: mobile ? 'reduce' : 'no-preference',
        permissions: ['clipboard-read', 'clipboard-write'],
      });
      const p = await ctx.newPage();
      p.setDefaultTimeout(8500);
      p.on('pageerror', (e) => {
        console.warn(e.message);
        errors.push(e.message);
      });
      const shot = (name) =>
        p.screenshot({
          path: out + '/' + (mobile ? 'phone-' : '') + name + '.jpg',
          quality: 90,
          mask: [p.locator('#chatPrompt,#guestCheck')],
        });
      const status = async (fn) => (await fn('status')).data.status;
      await p.goto(origin);
      await p.evaluate(() => document.fonts.ready);
      await shot('home');
      await p.click('#copyInvite');
      await p.waitForSelector('#chatPrompt');
      await shot('copy');
      assert.equal(
        await p.inputValue('#chatPrompt'),
        await p.evaluate(() => navigator.clipboard.readText()),
      );
      assert.equal(await p.evaluate(() => sessionStorage.getItem('lukis.pendingInvite')), null);
      const a = await agent(p);
      const before = await p.evaluate(() => serializeProject());
      const join = await a('join');
      assert.equal(join.status, 'awaiting_approval');
      await p.waitForSelector('#guestCheck');
      assert.equal((await p.innerText('#guestCheck')).replace(/ /g, ''), join.check);
      await shot('approval');
      await a('join', {}, 409);
      await a('read', {}, 403);
      assert.equal(await p.isChecked('#guestRead'), false);
      await p.click('#allowChat');
      await p.waitForSelector('.guestNote.codex:visible');
      assert.equal(await status(a), 'authorized');
      if (!mobile) {
        await p.waitForTimeout(720);
        await shot('type');
        await p.waitForTimeout(1450);
      }
      assert.match(await p.innerText('.guestNote.codex'), /Jom lukis!/);
      if (mobile)
        assert.equal(
          await p.evaluate(
            () => getComputedStyle(document.querySelector('.guestCursor')).transitionDuration,
          ),
          '0s',
        );
      await shot('hello');
      assert((await a('read')).error);
      assert((await a('working', { target: 'page' })).error);
      assert.equal(await p.locator('.agentFrame').count(), 0);
      assert.equal((await a('working', { target: 'draft' })).data.activity, 'draft');
      assert.equal(await p.locator('.agentFrame').count(), 0);
      assert.equal((await a('idle')).data.activity, 'idle');
      assert.equal(await p.evaluate(() => serializeProject()), before);
      await p.click('#connectAI');
      await p.click('[data-invite="claude"]');
      await p.waitForSelector('#chatPrompt');
      const b = await agent(p);
      const invite = await b('join');
      await p.waitForSelector('#guestCheck');
      assert.equal((await p.innerText('#guestCheck')).replace(/ /g, ''), invite.check);
      await p.check('#guestRead');
      await p.click('#allowChat');
      await p.waitForSelector('.guestNote.claude:visible');
      assert.equal(await p.locator('#desk .guestCursor').count(), 2);
      const read = (await b('read')).data;
      assert(read.revision && read.layers.length);
      const layer = read.layers.find((l) => !l.locked && l.x > 2);
      assert(layer);
      const changes = { layer: layer.id, x: layer.x - 2 };
      const preview = await b('preview', { revision: read.revision, changes });
      assert(preview.data?.preview_id && preview.png, preview.error);
      assert((await a('read')).error);
      await p.waitForSelector('.agentFrame.claude:visible');
      await p.waitForTimeout(460);
      await shot('two-chats');
      const proposal = await b('propose', {
        preview_id: preview.data.preview_id,
      });
      assert.equal(proposal.data.status, 'pending');
      assert.equal(await p.locator('.agentFrame').count(), 0);
      await p.click('#connectAI');
      await p.click('[data-guest=claude] [data-do=review]');
      await p.waitForSelector('#aiApply:enabled');
      await p.click('#aiDiscard');
      assert.equal(await status(b), 'discarded');
      const designs = ['menu', 'logo', 'box'].map((preset) => ({
        preset,
        name: 'Kedai Pagi',
        mascot: 'bao',
        palette: 'cherry',
      }));
      assert.equal((await a('create', { designs })).data.designs, 3);
      await p.waitForSelector('#chatReview');
      await p.waitForTimeout(650);
      await shot('drawing');
      assert.equal(await p.locator('#chatReview figure').count(), 3);
      assert.equal(await p.evaluate(() => serializeProject()), before);
      assert((await a('create', { designs })).error);
      const other = await b('create', {
        designs: [{ name: 'Pagi', preset: 'logo', palette: 'pandan' }],
      });
      assert.equal(other.data.designs, 1);
      assert.equal(await p.locator('#chatReview figure').count(), 3);
      if (!mobile) await p.waitForTimeout(3800);
      await shot('preview');
      await p.click('#addDraft');
      assert.equal(await status(a), 'applied');
      assert.equal(await status(b), 'pending');
      assert.equal(await p.evaluate(() => doc.boards.length), 3);
      await p.waitForTimeout(370);
      await shot('added');
      await p.click('#connectAI');
      await shot('manage');
      await p.click('[data-guest=claude] [data-do=review]');
      await p.click('#addDraft');
      assert.equal(await p.evaluate(() => doc.boards.length), 4);
      await p.click('#undo');
      assert.equal(await p.evaluate(() => doc.boards.length), 3);
      await p.click('#connectAI');
      await p.click('[data-guest=codex] [data-do=share]');
      await p.click('#shareChatPage');
      assert((await a('read')).data.revision);
      assert((await b('read')).error);
      await p.click('[data-guest=codex] [data-do=end]');
      await p.waitForTimeout(150);
      await a('status', {}, 401);
      assert.equal(await status(b), 'applied');
      await p.click('[data-guest=claude] [data-do=end]');
      assert.equal(await p.locator('.guestCursor').count(), 0);
      await p.click('#close');
      assert.equal(await p.innerText('#connectAI span'), 'Connect AI');
      await ctx.close();
      console.log(mobile ? 'Mobile and reduced motion passed' : 'Desktop and layer motion passed');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Run against a loopback Worker. The simulated chat uses a private, in-memory
// cookie jar. No model, personal account or production connection is needed.
const { chromium, request } = require('playwright');
const assert = require('node:assert/strict');
const origin = new URL(process.env.LUKIS_TEST_ORIGIN || 'http://127.0.0.1:18951').origin;
assert(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));

async function checkFrame(page, previousWidth = 0) {
  const frame = page.locator('.agentFrame.codex:visible');
  await frame.waitFor();
  assert.equal(await frame.count(), 1);
  assert.equal(
    await frame.evaluate((el) => !!el.closest('#holder')),
    false,
    'Activity entered the artwork',
  );
  assert.equal(await frame.evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
  // Both camera motion and the activity overlay may update on an animation frame.
  await page.waitForFunction(
    (prior) => {
      const holder = document.querySelector('#holder').getBoundingClientRect();
      const glow = document.querySelector('.agentFrame.codex')?.getBoundingClientRect();
      return (
        glow &&
        holder.width > prior + 2 &&
        ['x', 'y', 'width', 'height'].every((k) => Math.abs(holder[k] - glow[k]) <= 2)
      );
    },
    previousWidth,
    { timeout: 2500 },
  );
  return (await frame.boundingBox()).width;
}

async function checkActivity(browser, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 930 },
    reducedMotion: mobile ? 'reduce' : 'no-preference',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const chat = await request.newContext();
  const errors = [];
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin);
    await page.click('#copyInvite');
    const prompt = await page.inputValue('#chatPrompt');
    const url = prompt.match(/https?:\/\/[^\s]+/)[0];
    assert(url.startsWith(origin + '/api/ai/invite/'));
    const call = async (action, args = {}, expected = 200) => {
      const response = await chat.post(url, {
        data: { action, ...args },
        maxRedirects: 0,
      });
      assert.equal(response.status(), expected, action + ' unexpected HTTP status');
      const body = await response.json();
      if (expected === 200) assert.equal(body.error, undefined, action + ': ' + body.error);
      return body;
    };
    const noGlow = async () => {
      assert.equal(await page.locator('.agentFrame:visible').count(), 0, 'Unexpected glow');
    };
    const note = page.locator('#desk .guestNote.codex');
    const dock = page.locator('button.guestDock.codex');
    const shot = async (name) =>
      page.screenshot({
        path: 'proof/activity/' + (mobile ? 'phone-' : '') + name + '.png',
      });
    const before = await page.evaluate(() => serializeProject());
    await noGlow();
    const join = await call('join');
    assert.equal(join.status, 'awaiting_approval');
    assert.equal((await page.innerText('#guestCheck')).replace(/\s/g, ''), join.check);
    await call('working', { target: 'page' }, 403);
    await call('idle', {}, 403);
    await noGlow();
    assert.equal(await page.isChecked('#guestRead'), false);
    await page.check('#guestRead');
    await page.click('#allowChat');
    await note.waitFor();
    await noGlow();
    await page.waitForTimeout(1440);
    await shot('greeting');
    await note.locator('button.guestMinimize').click();
    await note.waitFor({ state: 'hidden' });
    await dock.waitFor();
    await page.waitForTimeout(320);
    await shot('minimised');
    await dock.click();
    await note.waitFor();
    await page.keyboard.press('Escape');
    await note.waitFor({ state: 'hidden' });
    await dock.waitFor();
    const connected = async () => {
      const { data } = await call('status');
      assert.equal(data.status, 'authorized');
      assert.equal(data.page_shared, true);
    };
    await connected();
    await noGlow();
    await call('working', { target: 'page' });
    const startWidth = await checkFrame(page);
    await page.waitForTimeout(920);
    await shot('working');
    if (mobile) {
      // #more is hidden on small screens. Zoom over the canvas centre instead.
      const box = await page.locator('#viewport').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -90);
    } else {
      await page.click('#more');
    }
    await checkFrame(page, startWidth);
    await shot('zoom');
    await call('idle');
    await page.locator('.agentFrame.codex').waitFor({ state: 'hidden' });
    await noGlow();
    await call('working', { target: 'draft' });
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await noGlow();
    await call('idle');
    await connected();
    await noGlow();
    await call('working', { target: 'page' });
    await checkFrame(page);
    await page.click('#connectAI');
    await page.click('[data-guest=codex] [data-do=share]');
    await noGlow();
    assert.equal((await call('status')).data.page_shared, false);
    await page.click('[data-guest=codex] [data-do=share]');
    await page.click('#shareChatPage');
    await connected();
    await call('working', { target: 'page' });
    await checkFrame(page);
    await page.evaluate(() => dispatchEvent(new StorageEvent('storage', { key: versionsPointer })));
    await noGlow();
    await call('working', { target: 'page' });
    await checkFrame(page);
    await page.click('[data-guest=codex] [data-do=end]');
    assert.equal(
      await page.locator('.agentFrame,.guestDock,.guestNote,.guestCursor,.guestMinimize').count(),
      0,
    );
    await page.waitForTimeout(150);
    await call('status', {}, 401);
    assert.equal(
      await page.evaluate(() => serializeProject()),
      before,
      'Activity changed the document',
    );
    assert.deepEqual(errors, []);
    console.log(
      mobile ? 'Phone activity and reduced motion passed' : 'Desktop activity and zoom passed',
    );
  } finally {
    await chat.dispose();
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await checkActivity(browser, false);
    await checkActivity(browser, true);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

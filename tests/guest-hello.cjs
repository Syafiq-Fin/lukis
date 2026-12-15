// Check the presence UI in the offline editor. No live invitations or model calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const directory = 'proof/hellos';
const editor = pathToFileURL('dist/Lukis.html').href;
const question = 'What are we making today?';
fs.mkdirSync(directory, { recursive: true });

async function checkGreeting(page, agent, width, reduced) {
  const label = agent === 'codex' ? 'Codex' : 'Claude';
  const selector = '#desk .guestNote.' + agent;
  const note = page.locator(selector);
  const cursor = page.locator('#desk .guestCursor.' + agent);
  const context = label + ' at ' + width;
  await page.evaluate((agent) => {
    window.guest = agentPresence(agent);
    window.beganGreeting = performance.now();
    guest.welcome();
  }, agent);

  if (!reduced) {
    await page.waitForFunction(
      ({ selector, question }) => {
        const root = document.querySelector(selector);
        const sub = root?.querySelector('small')?.innerText;
        return root?.innerText.includes('Jom lukis!') && sub && (!question || sub === question);
      },
      { selector, question: agent === 'codex' ? question : null },
      { timeout: 3800 },
    );
    // Let the last cursor move and the remaining letters settle for the proof.
    await page.waitForTimeout(agent === 'codex' ? 1420 : 1760);
  }
  const facts = await note.evaluate((root) => {
    const rect = root.getBoundingClientRect();
    const desk = document.getElementById('desk').getBoundingClientRect();
    const character = root.querySelector('.helloBuddy');
    const svg = character?.matches('svg') ? character : character?.querySelector('svg');
    const fits = (element) => {
      const box = element.getBoundingClientRect();
      return (
        box.width > 0 &&
        box.height > 0 &&
        box.left >= Math.max(desk.left, 0) - 1 &&
        box.top >= Math.max(desk.top, 0) - 1 &&
        box.right <= Math.min(desk.right, innerWidth) + 1 &&
        box.bottom <= Math.min(desk.bottom, innerHeight) + 1
      );
    };
    const small = root.querySelector('small');
    return {
      visible: !root.hidden && getComputedStyle(root).opacity !== '0',
      title: root.innerText,
      subline: small?.innerText.trim(),
      character: svg?.innerHTML,
      fit:
        !!small &&
        !!svg &&
        [root, small, svg].every(fits) &&
        small.scrollWidth <= small.clientWidth + 1 &&
        rect.width <= desk.width + 1,
      animations: root
        .getAnimations({ subtree: true })
        .filter((a) => a.pending || a.playState === 'running').length,
      elapsed: performance.now() - window.beganGreeting,
    };
  });
  assert(facts.visible, context + ' greeting hidden');
  assert.match(facts.title, /Jom lukis!/, context);
  assert(facts.subline, context + ' missing subline');
  if (agent === 'codex') assert.equal(facts.subline, question, context);
  assert(facts.character, context + ' missing inline character');
  assert(facts.fit, context + ' greeting is clipped');
  if (reduced) {
    assert(facts.elapsed < 500, context + ' did not appear immediately');
    assert.equal(facts.animations, 0, context + ' animates with reduced motion');
  }
  assert(await cursor.isVisible(), context + ' missing cursor');
  assert.equal((await cursor.innerText()).trim(), label, context);
  await page.screenshot({ path: directory + '/' + agent + '-' + width + '.png' });

  if (agent === 'codex' && width === 1440) {
    await note.waitFor({ state: 'hidden', timeout: Math.max(1, 6000 - facts.elapsed) });
    assert(
      await page.evaluate(() => performance.now() - window.beganGreeting < 6000),
      'Greeting stayed six seconds',
    );
    assert(await cursor.isVisible(), 'Parked cursor disappeared');
  } else if (agent === 'codex') {
    await page.dispatchEvent('#desk', 'pointerdown', { pointerType: 'mouse', bubbles: true });
    assert(await note.isHidden(), context + ' held the workspace after pointerdown');
  } else {
    await page.evaluate(() => guest.point(aiCapture('page').snapshot, { bg: '#334455' }));
    assert(await note.isHidden(), context + ' did not yield to an edit');
    assert(await cursor.isVisible(), context + ' cursor missing after point');
  }

  // Disconnect during an active greeting to catch delayed callbacks.
  await page.evaluate(() => {
    guest.welcome();
    guest.remove();
  });
  assert.equal(await page.locator('#desk .guestNote, #desk .guestCursor').count(), 0, context);
  return { subline: facts.subline, character: facts.character };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const [width, height, reduced] of [
      [320, 568, true],
      [390, 844, false],
      [1280, 720, true],
      [1440, 930, false],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        reducedMotion: reduced ? 'reduce' : 'no-preference',
        offline: true,
      });
      page.setDefaultTimeout(7500);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(editor);
      await page.waitForSelector('#poster svg');
      const state = () =>
        page.evaluate(() => [
          serializeProject(),
          undo.length,
          redo.length,
          localStorage.getItem('lukis.v3'),
        ]);
      const before = await state();
      const codex = await checkGreeting(page, 'codex', width, reduced);
      const claude = await checkGreeting(page, 'claude', width, reduced);
      assert.notEqual(codex.character, claude.character, 'Identical characters');
      assert.notEqual(codex.subline, claude.subline, 'Identical greetings');
      assert.deepEqual(await state(), before, 'Greeting changed the document, history or autosave');
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      'Offline greetings passed at 320, 390, 1280 and 1440 pixels. Screenshots in ' + directory,
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

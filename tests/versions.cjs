// Browser contracts for local history, selective merges and recovery.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
const out = 'proof/versions';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(6500);
  const desk = async () => {
    if (await p.locator('#versions').isVisible()) await p.click('#versions');
    else {
      await p.click('#studioTools');
      await p.click('#tool-git');
    }
    await p.waitForSelector('#versionSave');
  };
  const capture = async (name) => p.screenshot({ path: out + '/' + name + '.png' });
  const close = async () => {
    await p.keyboard.press('Escape');
    await p.waitForSelector('#modal', { state: 'hidden' });
  };
  const version = async (name) => {
    await p.fill('#versionName', name);
    await p.click('#versionSave');
    await p
      .locator('#versionList li')
      .filter({ has: p.getByText(name, { exact: true }) })
      .first()
      .waitFor();
  };
  const compare = async (name) => {
    await p
      .locator('#versionList li')
      .filter({ has: p.getByText(name, { exact: true }) })
      .first()
      .getByRole('button', { name: 'Compare' })
      .click();
    await p.waitForSelector('#projectReview');
    await p.evaluate(() =>
      Promise.all([...document.querySelectorAll('.changeProofs img')].map((img) => img.decode())),
    );
  };
  const apply = async (selector = '#pickApply') => {
    await p.click(selector);
    await p.waitForSelector('#modal', { state: 'hidden' });
  };
  const pick = async (text) =>
    p.locator('.vChange').filter({ hasText: text }).first().locator('input').check();
  const noOverflow = async () => {
    const issues = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          'dialog,#dialogBody,#versionDesk,#projectReview,.vPick,.vBranch,.vTools,#versionList',
        ),
      ]
        .filter((a) => a.clientWidth + 2 < a.scrollWidth)
        .map((a) => [a.id || a.className, a.clientWidth, a.scrollWidth]),
    );
    assert.deepEqual(issues, []);
  };
  try {
    await p.goto(url);
    await p.waitForSelector('#poster svg');
    const initial = await p.evaluate(() => serializeProject());
    const before = await p.evaluate(() => design().layers.find((a) => a.id === 'title').y);
    // Leave both Undo and Redo populated before forking from Main.
    await p.evaluate(() => {
      const title = doc.name;
      edit(() => {
        doc.name = 'Parent draft';
      });
      edit(() => {
        doc.name = title;
      });
      edit(() => {
        doc.name = 'Next draft';
      });
    });
    await p.click('#undo');
    const parentRef = await p.evaluate(() => versionIdentity());
    await desk();
    await noOverflow();
    await version('Original poster');
    await p.click('#branchNew');
    await p.fill('#branchName', 'Launch');
    await p.click('#branchCreate');
    await p.locator('.vCurrent').filter({ hasText: 'Launch' }).waitFor();
    await close();
    const forkRef = await p.evaluate(() => versionIdentity());
    assert.equal(forkRef.project, parentRef.project);
    assert.notEqual(forkRef.branch, parentRef.branch);
    for (const [control, title] of [
      ['undo', 'Parent draft'],
      ['redo', 'Kopi Club'],
      ['redo', 'Next draft'],
      ['undo', 'Kopi Club'],
    ]) {
      await p.click('#' + control);
      assert.equal(await p.evaluate(() => doc.name), title);
      assert.deepEqual(await p.evaluate(() => versionIdentity()), forkRef);
    }
    await p.evaluate(() =>
      edit(() => {
        const s = changeScene();
        s.layers.find((l) => l.id === 'title').y += 27;
        s.layers = s.layers.filter((l) => l.id !== 'art');
        s.bg = '#ff8899';
      }),
    );
    assert.deepEqual(await p.evaluate(() => versionChangedIds()), ['K01-en-portrait']);
    const launch = await p.evaluate(() => serializeProject());
    await desk();
    await version('Launch variant');
    await capture('history');
    await noOverflow();
    await p.click('[data-switch="0"]');
    await p.waitForSelector('#modal', { state: 'hidden' });
    assert.equal(await p.evaluate(() => serializeProject()), initial);
    await p.reload();
    await p.waitForSelector('#poster svg');
    await desk();
    await p.locator('.vCurrent').filter({ hasText: 'Main' }).waitFor();
    await p.click('[data-switch="1"]');
    await p.waitForSelector('#modal', { state: 'hidden' });
    assert.equal(await p.evaluate(() => serializeProject()), launch);
    await desk();
    await compare('Original poster');
    await capture('compare');
    await noOverflow();
    assert.match(await p.locator('#versionEdits').innerText(), /Restore Illustration/);
    await p.uncheck('#highlightChanges');
    await p.check('#highlightChanges');
    await pick('Restore Illustration');
    assert.equal(await p.locator('#openIncoming').isDisabled(), true);
    await apply();
    assert.equal(await p.evaluate(() => design().layers.some((l) => l.id === 'art')), true);
    assert.equal(
      await p.evaluate(() => design().layers.find((a) => a.id === 'title').y),
      before + 27,
    );
    assert.equal(await p.evaluate(() => design().bg), '#ff8899');
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject()), launch);
    await desk();
    await compare('Original poster');
    await apply('#openIncoming');
    assert.equal(await p.evaluate(() => serializeProject()), initial);
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject()), launch);
    await p.click('#redo');
    assert.equal(await p.evaluate(() => serializeProject()), initial);
    const changes = await p.evaluate(() => {
      edit(() => {
        const s = changeScene();
        s.layers.find((a) => a.id === 'title').x += 9;
        doc.approved[key()] = true;
      });
      const incoming = JSON.parse(serializeProject());
      const p = incoming.products[0];
      p.price_myr = '9.50';
      p.name_en = 'Espresso New';
      const s = (incoming.scenes[key()] = make(p, 'en', 'portrait'));
      s.layers.find((a) => a.id === 'title').y += 14;
      incoming.mcpSource = 'Agent';
      incoming.mcpChanges = [];
      return incoming;
    });
    await p.setInputFiles('#reviewFile', {
      name: 'agent.lukis',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(changes)),
    });
    await p.waitForSelector('#pickApply');
    assert.match(await p.innerText('#changeCounts'), /6 changed/);
    await pick('Price · 6');
    await p.click('#reviewNext');
    assert.equal(
      await p.locator('.vChange').filter({ hasText: 'Price · 6' }).locator('input').isChecked(),
      true,
    );
    await p.click('#reviewPrev');
    await apply();
    assert.equal(await p.evaluate(() => row().price_myr), '9.50');
    assert.equal(await p.evaluate(() => row().name_en), 'Espresso');
    assert.equal(await p.evaluate(() => design().layers.find((a) => a.id === 'title').y), before);
    assert.equal(await p.evaluate(() => Object.keys(doc.approved).length), 0);
    assert.equal(
      await p.evaluate(() =>
        langs.every((l) => Object.keys(SIZES).every((z) => design(row(), l, z).price === '9.50')),
      ),
      true,
    );
    // Both acceptance paths for a client form belong to the current branch.
    await p.evaluate(async () => {
      const product = row();
      const policy = {
        id: 'form-1',
        fields: ['price_myr', 'name_en'],
        hash: await briefDigest(product),
      };
      edit(() => {
        doc.clientForms = { [product.sku]: policy };
      });
    });
    const sourceRef = await p.evaluate(() => versionIdentity());
    for (const full of [true, false]) {
      await p.evaluate(async () => {
        const request = {
          type: 'lukis.changes.1',
          id: 'form-1',
          sku: row().sku,
          changes: { price_myr: '8.90', name_en: 'New blend' },
        };
        await readClientProposal(
          new File([JSON.stringify(request)], 'proposal.lukis-changes', {
            type: 'application/json',
          }),
        );
      });
      assert.equal(await p.innerText('#openIncoming'), 'Apply all');
      if (!full) await pick('Price · 6');
      await apply(full ? '#openIncoming' : '#pickApply');
      assert.equal(await p.evaluate(() => row().price_myr), '8.90');
      assert.equal(await p.evaluate(() => row().name_en), full ? 'New blend' : 'Espresso');
      assert.deepEqual(await p.evaluate(() => versionIdentity()), sourceRef);
      await p.click('#undo');
      assert.deepEqual(await p.evaluate(() => versionIdentity()), sourceRef);
      assert.equal(await p.evaluate(() => row().price_myr), '9.50');
    }
    // Opening an unrelated .lukis file still starts its own project history.
    await p.setInputFiles('#reviewFile', {
      name: 'separate.lukis',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...changes, name: 'A different project' })),
    });
    await p.waitForSelector('#openIncoming');
    assert.equal(await p.innerText('#openIncoming'), 'Open project');
    await apply('#openIncoming');
    assert.notEqual(await p.evaluate(() => versionIdentity().project), sourceRef.project);
    await p.click('#undo');
    assert.deepEqual(await p.evaluate(() => versionIdentity()), sourceRef);
    await desk();
    await version('Final · internal only');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#historyExport')]);
    const bytes = fs.readFileSync(await dl.path());
    const archive = JSON.parse(bytes);
    assert.equal(archive.kind, 'lukis-history');
    assert.equal(archive.branches.length, 2);
    assert(archive.commits.some((c) => c.name.startsWith('Before restore')));
    const privateDraft = await p.evaluate(() => serializeProject());
    assert(!privateDraft.includes('Final · internal only') && !privateDraft.includes('historyRef'));
    await p.setInputFiles('#historyFile', {
      name: 'backup.lukis-history',
      mimeType: 'application/json',
      buffer: bytes,
    });
    await p
      .locator('#versionStatus')
      .filter({ hasText: /Imported/ })
      .waitFor();
    assert.equal(await p.evaluate(() => serializeProject()), privateDraft);
    assert.equal(await p.locator('#versionProject option').count(), 2);
    await p.setInputFiles('#historyFile', {
      name: 'invalid.lukis-history',
      mimeType: 'application/json',
      buffer: Buffer.from('{"kind":"lukis-history"}'),
    });
    await p.waitForSelector('#versionStatus.danger');
    await close();
    for (const width of [390, 320]) {
      await p.setViewportSize({ width, height: width === 320 ? 650 : 844 });
      await desk();
      await noOverflow();
      await capture('history-' + width);
      await compare('Original poster');
      await noOverflow();
      await capture('compare-' + width);
      await close();
    }
    await p.setViewportSize({ width: 1440, height: 950 });
    await desk();
    await compare('Original poster');
    await p.evaluate(() => edit(() => (doc.name = 'New draft')));
    await p.click('#openIncoming');
    await p.waitForSelector('#versionAlert');
    assert.match(await p.innerText('#versionAlert'), /canvas has changed/);
    assert.equal(await p.evaluate(() => doc.name), 'New draft');
    await close();
    const other = await context.newPage();
    await other.goto(url);
    await other.waitForSelector('#poster svg');
    await other.evaluate(() => edit(() => (doc.name = 'Another tab')));
    await p.evaluate(() => edit(() => (doc.name = 'Stale tab')));
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem('lukis.v3')).name),
      'Another tab',
    );
    assert.deepEqual(errors, []);
    const result = {
      status: 'passed',
      widths: [1440, 390, 320],
      checks: [
        'save',
        'branch',
        'pre-fork undo and redo retain branch',
        'client apply all and selected retain history',
        'unrelated files get independent history',
        'switch',
        'reload',
        'deleted-layer restore',
        'merge',
        'undo',
        'redo',
        'client proposal',
        'linked price across 6',
        'archive integrity',
        'history privacy',
        'import validation',
        'newer draft',
        'concurrent tabs',
      ],
      errors,
    };
    fs.writeFileSync(out + '/report.json', JSON.stringify(result, null, 2));
    console.log(result);
  } catch (e) {
    console.error(errors);
    console.error(
      await p.evaluate(
        () =>
          document.querySelector('#modal')?.innerText.slice(0, 1800) ||
          document.querySelector('#boot')?.textContent,
      ),
    );
    await capture('failed');
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Real browser pipeline on the 30-product fixture, no provider or network.
// Timings are wall-clock observations on this host, not model inference.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const output = 'proof/ai/bench';
fs.mkdirSync(output, { recursive: true });
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Network use');
    });
    await p.goto(pathToFileURL(path.resolve('dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    const report = await p.evaluate(async () => {
      const brief = {
        title: 'Kopi Pagi',
        eyebrow: 'KUALA LUMPUR',
        subtitle: 'Freshly brewed, every morning.',
        price: 'RM 6.90',
        cta: 'Order now',
        style: 'Playful retro Malaysian coffee shop',
      };
      const start = performance.now();
      const directions = await localStudioPlan(brief, { refine: true });
      const draft = performance.now();
      const original = serializeProject();
      const plan = await studioLocalCampaign(directions.items[0]);
      const ready = performance.now();
      if (original !== serializeProject()) throw Error('Draft changed the original');
      plan.apply([]);
      const inserted = performance.now();
      validate(doc);
      const result = {
        variants: 0,
        correct: 0,
        unique: 0,
        overflows: 0,
        issue_counts: {},
        proof_by_code: {},
        example_issues: [],
      };
      const keys = new Set();
      let i = 0;
      for (const p of doc.products)
        for (const language of langs)
          for (const z of Object.keys(SIZES)) {
            const product = doc.boards[i++],
              id = key(product, language, z),
              s = doc.scenes[id];
            if (!s) throw Error('Missing variant ' + i);
            keys.add(id);
            result.variants++;
            const field = (k) => s.layers.find((l) => l.role === k && !l.hidden)?.text;
            if (
              field('title') === p['name_' + language] &&
              field('price') === 'RM ' + p.price_myr &&
              field('cta') === p['cta_' + language]
            )
              result.correct++;
            if (overflow(s)) result.overflows++;
            const checks = await studioProof(s);
            for (const issue of checks.issues) {
              result.issue_counts[issue.severity] = (result.issue_counts[issue.severity] || 0) + 1;
              result.proof_by_code[issue.code] = (result.proof_by_code[issue.code] || 0) + 1;
              if (result.example_issues.length < 3)
                result.example_issues.push({ board: key(p, language, z), issue });
            }
          }
      const proofed = performance.now();
      result.unique = keys.size;
      result.timings_ms = {
        three_directions_with_proof: Math.round(draft - start),
        prepare_180: Math.round(ready - draft),
        commit_and_initial_canvas: Math.round(inserted - ready),
        verify_all_and_visual_checks: Math.round(proofed - inserted),
      };
      result.master = directions.items[0].name;
      const saved = serializeProject();
      historyStep(undo, redo);
      result.undo_exact = serializeProject() === original;
      historyStep(redo, undo);
      result.redo_exact = serializeProject() === saved;
      return result;
    });
    console.log(report);
    assert.equal(report.variants, 180);
    assert.equal(report.unique, 180);
    assert.equal(report.correct, 180);
    assert.equal(report.overflows, 0);
    assert.deepEqual(report.issue_counts, {});
    assert.ok(report.undo_exact && report.redo_exact);
    const source = await p.evaluate(() => serializeProject());
    fs.writeFileSync(output + '/Kopi-Pagi-180.lukis', source);
    const boards = JSON.parse(source);
    let matched = 0;
    const hashes = await p.evaluate(async () => {
      const results = [];
      for (const product of doc.boards) {
        const scene = doc.scenes[key(product, product.lang, product.size)];
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(render(scene)));
        results.push(
          Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join(''),
        );
      }
      return results;
    });
    const { createHash } = require('node:crypto');
    for (const [i, product] of boards.boards.entries()) {
      const scene = boards.scenes[[product.sku, product.lang, product.size].join('-')];
      fs.writeFileSync(output + '/native.json', JSON.stringify(scene));
      execFileSync(
        'target/release/lukis',
        ['render', output + '/native.json', output + '/native.svg'],
        { stdio: 'pipe' },
      );
      const digest = createHash('sha256')
        .update(fs.readFileSync(output + '/native.svg', 'utf8').trim())
        .digest('hex');
      if (digest === hashes[i]) matched++;
    }
    assert.equal(matched, 180);
    assert.deepEqual(errors, []);
    report.matching_native_svg = matched;
    report.network_requests = 0;
    fs.writeFileSync(output + '/results.json', JSON.stringify(report, null, 2));
    console.log('Matched', matched, 'native SVGs. All 540 commercial fields correct.');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

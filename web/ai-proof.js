// The visual pass uses the same Rust-rendered paths as the export. The
// assistant receives short findings, never labels, copy, files or SVG strings.
const studioProof = (() => {
  const type = (l) => l.kind === 'text' || l.kind === 'button';
  const editable = (l) =>
    l &&
    !l.locked &&
    !l.hidden &&
    l.opacity !== 0 &&
    !l.component &&
    !l.flow &&
    !l.brandLinks &&
    !l.group;
  const fits = (a, h) =>
    a.x >= -0.01 && a.y >= -0.01 && a.x + a.w <= 1080.01 && a.y + a.h <= h + 0.01;
  const intersects = (a, b) =>
    a.x < b.x + b.w && a.y < b.y + b.h && a.x + a.w > b.x && a.y + a.h > b.y;
  const visible = (l, h) =>
    !l.hidden && l.opacity !== 0 && intersects(bounds(l), { x: 0, y: 0, w: 1080, h });
  // Geometry makes repeated findings distinguishable without echoing a
  // layer label, a product field or a guest-supplied caption into chat.
  function subject(scene, id) {
    const l = scene.layers.find((a) => a.id === id);
    if (!l) return 'the design';
    const x = (l.x + l.w / 2) / 1080,
      y = (l.y + l.h / 2) / SIZES[scene.size];
    const column = x < 0.35 ? 'left' : x > 0.65 ? 'right' : '';
    const row = y < 0.34 ? 'top' : y > 0.66 ? 'bottom' : '';
    const position = [row, column].filter(Boolean).join(' ') || 'centre';
    const name = l.kind === 'button' ? 'button' : l.kind === 'text' ? 'text' : 'artwork';
    return 'the ' + name + ' at the ' + position;
  }
  function publish(scene) {
    return ({ code, level, layerId }) => {
      const label = subject(scene, layerId);
      const explanations = {
        asset: 'Replace the missing artwork.',
        blank: 'Add a visible layer.',
        clip: 'Move ' + label + ' inside the artboard.',
        contrast: 'Increase contrast for ' + label + '.',
        covered: 'Check the stacking order. A shape covers ' + label + '.',
        empty: 'Add copy or remove the empty text frame.',
        overflow: 'Give ' + label + ' more room or shorten the copy.',
        overlap: 'Separate ' + label + ' from adjacent text.',
        price: 'Check the price against its linked amount.',
        render: 'Check the layer settings.',
        spacing: 'Check the gaps between repeated elements.',
        photo: 'Check ' + label + ' against the image underneath.',
      };
      return {
        code,
        layer: layerId || '',
        severity: level,
        message: explanations[code] || explanations.render,
      };
    };
  }
  const fixed = {
    clip: (label) => 'Moved ' + label + ' inside the artboard.',
    contrast: (label) => 'Improved contrast for ' + label + '.',
    overflow: (label) => 'Enlarged the frame for ' + label + '.',
    overlap: (label) => 'Moved ' + label + ' clear of overlapping text.',
    spacing: () => 'Evened out repeated shapes.',
  };

  // For a photograph behind text, a solid-fill calculation is unreliable.
  // Compare the painted glyph mask to the actual background at 1/3 scale.
  async function pixels(scene) {
    const surface = document.createElement('canvas');
    surface.width = 360;
    surface.height = SIZES[scene.size] / 3;
    const context = surface.getContext('2d', { willReadFrequently: true });
    if (!context) throw Error('Preview unavailable.');
    const image = new Image();
    const url = URL.createObjectURL(new Blob([render(scene)], { type: 'image/svg+xml' }));
    try {
      image.src = url;
      await image.decode();
      context.drawImage(image, 0, 0, surface.width, surface.height);
      return context.getImageData(0, 0, surface.width, surface.height).data;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function checkPhotos(scene, issues) {
    if (!scene.layers.some((l) => l.kind === 'image')) return;
    let sampled = 0;
    for (const [i, l] of scene.layers.entries()) {
      if (l.kind !== 'text' || !l.text.trim()) continue;
      const under = scene.layers.slice(0, i).filter((a) => intersects(bounds(a), bounds(l)));
      const photo = under.findLastIndex((a) => a.kind === 'image');
      if (photo < 0) continue;
      const box = bounds(l);
      if (
        under
          .slice(photo + 1)
          .some(
            (a) =>
              a.kind === 'rect' &&
              !a.rotation &&
              (a.opacity ?? 100) === 100 &&
              a.x <= box.x &&
              a.y <= box.y &&
              a.x + a.w >= box.x + box.w &&
              a.y + a.h >= box.y + box.h,
          )
      )
        continue;
      let uncertain = true;
      // Limit work for large uploads. An unsampled background still needs review.
      if (sampled++ < 4 && !scene.dither) {
        try {
          const bg = await pixels({ ...scene, layers: under });
          const mask = await pixels({
            ...scene,
            bg: '#FFFFFF',
            layers: [{ ...l, fill: '#000000', opacity: 100 }],
          });
          let count = 0,
            low = 0;
          const threshold = l.px < 24 ? 4.5 : 3;
          for (let k = 0; k < mask.length; k += 4) {
            if (mask[k] > 90) continue;
            const paint =
              '#' + (bg[k] * 65536 + bg[k + 1] * 256 + bg[k + 2]).toString(16).padStart(6, '0');
            count++;
            if (inspectionRatio(l.fill, paint, l.opacity ?? 100) < threshold) low++;
          }
          uncertain = count < 12 || low / count > 0.15;
        } catch {
          // Failing to read pixels never counts as a pass.
        }
      }
      if (uncertain) issues.push({ code: 'photo', layerId: l.id, level: 'warning' });
    }
  }

  async function scan(scene) {
    const height = SIZES[scene.size];
    const page = { ...scene, layers: scene.layers.filter((l) => visible(l, height)) };
    const svg = render(page);
    const issues = inspectScene(page, null, svg);
    const price = page.layers.find((l) => l.id === 'price' && l.kind === 'text');
    if (price && page.price && price.text.trim() !== 'RM ' + page.price)
      issues.push({ code: 'price', layerId: price.id, level: 'error' });
    await checkPhotos(page, issues);
    return issues;
  }

  // Every change is a hypothesis. Keep it only if another full scan removes
  // the targeted finding and adds no other one. Protect all linked content.
  function candidates(scene, issue) {
    const at = (id) => scene.layers.find((l) => l.id === id);
    const l = at(issue.layerId),
      h = SIZES[scene.size];
    const patches = [];
    const patch = (layer, properties) => patches.push([[layer.id, properties]]);
    if (issue.code === 'overlap') {
      const other = at(issue.otherId);
      if (!l || !other) return patches;
      for (const [moving, anchor] of [
        [other, l],
        [l, other],
      ]) {
        if (!editable(moving) || moving.rotation) continue;
        const b = bounds(anchor);
        const moves = [
          [0, b.y + b.h + 8 - moving.y],
          [0, b.y - 8 - moving.h - moving.y],
          [b.x + b.w + 8 - moving.x, 0],
          [b.x - 8 - moving.w - moving.x, 0],
        ].sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        for (const [dx, dy] of moves) {
          const dest = { ...moving, x: moving.x + dx, y: moving.y + dy };
          if (Math.hypot(dx, dy) > h * 0.13 || !fits(dest, h)) continue;
          if (
            scene.layers.some(
              (a) =>
                a !== moving &&
                visible(a, h) &&
                intersects(bounds(a), dest) &&
                !intersects(bounds(a), moving),
            )
          )
            continue;
          patch(moving, { x: dest.x, y: dest.y });
        }
      }
    } else if (issue.code === 'spacing') {
      const group = issue.group.map(at);
      if (!group.every((a) => editable(a) && ['rect', 'ellipse', 'motif', 'icon'].includes(a.kind)))
        return patches;
      const axis = issue.axis,
        start = group[0][axis],
        step = (group.at(-1)[axis] - start) / (group.length - 1);
      const changes = group.slice(1, -1).map((a, i) => [a.id, { [axis]: start + (i + 1) * step }]);
      if (changes.every(([id, props]) => Math.abs(at(id)[axis] - props[axis]) <= 36))
        patches.push(changes);
    } else if (editable(l) && type(l)) {
      if (issue.code === 'contrast' && issue.fill && !scene.dither) {
        const palette = [
          ...new Set(scene.layers.filter((a) => visible(a, h) && type(a)).map((a) => a.fill)),
        ];
        // Prefer the current design's inks over introducing new black or white.
        const inks = palette.filter((c) => c !== l.fill && /^#[0-9a-f]{6}$/i.test(c));
        for (const fill of new Set([...inks.slice(0, 2), issue.fill])) patch(l, { fill });
      } else if (issue.code === 'clip') {
        const b = bounds(l);
        if (b.w <= 1080 && b.h <= h && l.w <= 1080 && l.h <= h) {
          const x = clamp(l.x - b.x + clamp(b.x, 0, 1080 - b.w), 0, 1080 - l.w);
          const y = clamp(l.y - b.y + clamp(b.y, 0, h - b.h), 0, h - l.h);
          patch(l, { x, y });
        }
      } else if (issue.code === 'overflow' && l.kind === 'text' && !l.rotation) {
        for (const [dw, dh] of [
          [0, 32],
          [60, 0],
          [110, 50],
        ]) {
          const w = Math.min(l.w + dw, 1080),
            height = Math.min(l.h + dh, h);
          const pivot = l.align === 'left' ? 0 : l.align === 'right' ? 1 : 0.5;
          const dest = {
            x: clamp(l.x - (w - l.w) * pivot, 0, 1080 - w),
            y: clamp(l.y - (height - l.h) / 2, 0, h - height),
            w,
            h: height,
          };
          patch(l, dest);
        }
      }
    }
    return patches;
  }

  return async function studioProof(scene, { refine = false } = {}) {
    let output = copyScene(scene);
    let problems = await scan(output);
    const beforeIssues = problems.map(publish(output)),
      fixes = [];
    const signature = (i) => JSON.stringify([i.code, i.layerId, i.otherId, i.level, i.group]);
    const seen = new Set();
    let attempts = 0;
    const budget = output.layers.some((l) => l.kind === 'image' && visible(l, SIZES[output.size]))
      ? 5
      : 12;
    if (refine)
      while (attempts < budget && fixes.length < 6) {
        const issue = problems.find((i) => fixed[i.code] && !seen.has(signature(i)));
        if (!issue) break;
        const target = signature(issue);
        seen.add(target);
        const previous = new Set(problems.map(signature));
        for (const edits of candidates(output, issue)) {
          if (attempts >= budget) break;
          attempts++;
          const changes = new Map(edits);
          const trial = {
            ...output,
            layers: output.layers.map((l) =>
              changes.has(l.id) ? { ...l, ...changes.get(l.id) } : l,
            ),
          };
          const next = await scan(trial);
          if (
            next.length >= problems.length ||
            next.some((i) => signature(i) === target || !previous.has(signature(i)))
          )
            continue;
          output = trial;
          problems = next;
          fixes.push(fixed[issue.code](subject(output, edits[0][0])));
          break;
        }
      }
    return { scene: output, issues: problems.map(publish(output)), beforeIssues, fixes };
  };
})();

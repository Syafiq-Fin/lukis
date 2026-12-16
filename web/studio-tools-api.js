// The editor, not the transport, resolves all design IDs. Only return the
// visible geometry, allowed styles and size-bounded PNGs to the paired client.
function studioAssets({ query = '', kind, limit = 12 }) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = [];
  function offer(type, id, name, tags = '') {
    const label = (name + ' ' + id + ' ' + tags).toLowerCase();
    if ((!kind || type === kind) && words.every((w) => label.includes(w)))
      results.push({ id: type + ':' + id, name });
  }
  for (const id of [
    'cup',
    'cold',
    'bake',
    'fruit',
    'pastry',
    'pie',
    'cookie',
    'cake',
    'bao',
    'toast',
    'kopi',
    'breakfast',
    'carton',
  ])
    offer('art', id, cap(id), ['kopi', 'cup', 'cold'].includes(id) ? 'coffee drink cafe' : 'food');
  for (const ph of PHOTOS) offer('photo', ph.id, ph.name, ph.tags);
  if (!kind || kind === 'icon')
    for (const [id, tags] of Object.entries(ICON_NAMES)) {
      if (results.length >= limit) break;
      offer('icon', id, cap(id.replaceAll('-', ' ')), tags);
    }
  return { assets: results.slice(0, limit) };
}
function studioBrand(s) {
  if (!s.shareBrand) throw Error('Brand Kit was not shared. Pair again with Brand Kit enabled.');
  return doc.brandKit || [];
}
function studioVisible(l, scene) {
  if (l.hidden || l.opacity === 0) return false;
  const r = bounds(l);
  return r.x + r.w > 0 && r.y + r.h > 0 && r.x < 1080 && r.y < SIZES[scene.size];
}
function studioGeometry(scene) {
  return scene.layers
    .filter((l) => studioVisible(l, scene))
    .map((l) => {
      const { id, kind, x, y, w, h, fill } = l;
      const out = {
        id,
        kind,
        x,
        y,
        w,
        h,
        fill,
        locked: !!l.locked,
        grouped: !!(l.component || l.flow),
      };
      if (['text', 'button'].includes(l.kind))
        Object.assign(out, { text: l.text, font: l.font, px: l.px });
      return out;
    });
}
async function studioSheet(items) {
  const canvas = document.createElement('canvas');
  const columns = Math.min(items.length, 3);
  const images = [];
  for (const { scene } of items) {
    const img = new Image(),
      url = URL.createObjectURL(new Blob([render(scene)], { type: 'image/svg+xml' }));
    try {
      img.src = url;
      await img.decode();
      images.push(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  for (const w of items.length === 1 ? [420, 320, 220, 140, 96] : [208, 166, 112, 80, 60]) {
    const heights = items.map(({ scene }) => Math.round((w * SIZES[scene.size]) / 1080));
    const h = Math.max(...heights);
    canvas.width = columns * w + (columns - 1) * 6;
    canvas.height = Math.ceil(images.length / columns) * (h + 6) - 6;
    const c = canvas.getContext('2d');
    c.fillStyle = '#f0efe9';
    c.fillRect(0, 0, canvas.width, canvas.height);
    images.forEach((img, i) =>
      c.drawImage(
        img,
        (i % columns) * (w + 6),
        Math.floor(i / columns) * (h + 6) + Math.floor((h - heights[i]) / 2),
        w,
        heights[i],
      ),
    );
    const png = canvas.toDataURL('image/png').split(',')[1];
    if (png && png.length <= 198000) return png;
  }
  throw Error('Use a simpler composition for the compact preview.');
}
function studioInput(s, args) {
  if (!args.preview_id) {
    if (args.index !== undefined) throw Error('Supply preview_id to choose a direction.');
    return { name: 'Shared design', scene: design(), mode: 'edit' };
  }
  const prior = s.preview;
  if (
    !prior ||
    prior.id !== args.preview_id ||
    !prior.plan.items ||
    prior.plan.mode === 'campaign' ||
    prior.plan.exportOnly
  )
    throw Error('Choose the most recent creative or layer preview.');
  const item = prior.plan.items[(args.index || 1) - 1];
  if (!item) throw Error('Choose an available direction number.');
  return { ...item, mode: prior.plan.mode };
}
function studioCheckFree(l, scene) {
  if (!l || !studioVisible(l, scene) || l.locked || l.component || l.flow)
    throw Error('Choose a visible, unlocked layer outside existing components and layouts.');
}
function studioSelection(scene, ids) {
  if (new Set(ids).size !== ids.length) throw Error('Choose each layer once.');
  return ids.map((id) => {
    const l = scene.layers.find((a) => a.id === id);
    studioCheckFree(l, scene);
    return l;
  });
}
async function studioLayerChanges(s, scene, edits) {
  for (const edit of edits) {
    const { id, kind, asset_id, variable, ...fields } = edit;
    if ([id, kind, asset_id].filter((v) => v !== undefined).length !== 1)
      throw Error('Choose one layer ID to edit, a new kind or an asset ID.');
    let layer;
    if (id !== undefined) {
      layer = scene.layers.find((a) => a.id === id);
      studioCheckFree(layer, scene);
    } else {
      if (scene.layers.length >= 100) throw Error('This design has reached 100 layers.');
      if (asset_id?.startsWith('logo:')) {
        const logo = studioBrand(s).find((v) => v.kind === 'logo' && 'logo:' + v.id === asset_id);
        if (!logo) throw Error('Choose a shared logo ID.');
        layer = kitLogoLayer(logo);
      } else if (asset_id) layer = await studioAssetLayer(asset_id);
      else {
        if (!kind) throw Error('Choose a layer type.');
        layer = shape(kind, '', tint(scene.bg), 80, 80, kind === 'text' ? 920 : 300, 140);
      }
      scene.layers.push(layer);
    }
    const type = ['text', 'button'].includes(layer.kind);
    if (
      !type &&
      ['text', 'font', 'align', 'tracking', 'leading', 'weight', 'px'].some((k) =>
        Object.hasOwn(fields, k),
      )
    )
      throw Error('Choose a text or button layer for typography.');
    if (
      fields.fill !== undefined &&
      (!kitHex(fields.fill) || ['image', 'vector', 'motif'].includes(layer.kind))
    )
      throw Error('Use a solid hex colour on a supported layer.');
    if (
      fields.text !== undefined &&
      ['title', 'price', 'cta', 'restaurant-name'].includes(layer.id)
    )
      throw Error('Use the linked campaign field to change this text.');
    if (fields.font) setTypeface(layer, fields.font);
    Object.assign(layer, fields);
    if (variable !== undefined) {
      const entry = studioBrand(s).find((v) => v.id === variable);
      if (!entry || !kitAccepts(layer, entry.kind))
        throw Error('Select a compatible shared brand variable.');
      kitApply(layer, entry);
    }
    if (type && !layer.text.trim()) throw Error('Supply visible text.');
    if (!studioVisible(layer, scene)) throw Error('Keep the layer on the page.');
    s.cursor?.point(s.cap.snapshot, { layer: layer.id, x: layer.x, y: layer.y });
  }
  render(scene);
}
function studioEditPlan(item, ctx) {
  const original = design(),
    id = key();
  const visual = render(item.scene) !== render(original);
  if (sameValues(original, item.scene)) throw Error('The design would be unchanged.');
  const next = copyScene(item.scene);
  // Do not silently disconnect links on unrelated artwork.
  for (const l of next.layers) {
    const prev = original.layers.find((a) => a.id === l.id);
    if (prev?.brandLinks && !sameValues(prev, l)) detachBrandOverrides({ layers: [l] });
  }
  const after = JSON.parse(serializeProject());
  after.scenes[id] = next;
  if (visual) delete after.approved[id];
  validateComponents(after);
  validateBrandKit(after);
  const json = JSON.stringify(after);
  if (json.length > 30000000 && enc.encode(json).length > 60 * 1024 * 1024 - 512)
    throw Error('This project is too large.');
  return studioPlan([item], {
    ...ctx,
    mode: 'edit',
    original,
    changed: [id],
    cleared: visual && doc.approved[id] ? [id] : [],
    commit() {
      if (overflow(next)) throw Error('Resolve text overflow before applying the draft.');
      edit(() => {
        doc.scenes[id] = next;
        if (visual) delete doc.approved[id];
        selected = '';
        selection.clear();
      });
      if (doc.scenes[id] !== next) throw Error('Could not apply the draft.');
    },
  });
}
function studioArrange(scene, args, component) {
  const layers = studioSelection(scene, args.ids),
    id = uid();
  if (component) {
    const name = args.name.trim();
    if (
      !name ||
      name.length > 60 ||
      layers.some((l) => ['price', 'title', 'cta', 'restaurant-name'].includes(l.id))
    )
      throw Error('Use a short component name and independent layers.');
    for (const l of layers) l.component = { id, group: id, part: uid(), name };
  } else {
    const gap = args.gap ?? 24,
      pad = args.padding ?? 0;
    if (layers.length < 2 || ![gap, pad].every((n) => n >= 0 && n <= 2000))
      throw Error('Select two or more layers and use 0–2000 px for gap and padding.');
    const frame = flowFrame(layers);
    layers.forEach(
      (l, order) =>
        (l.flow = {
          id,
          order,
          gap,
          pad,
          axis: args.axis === 'row' ? 'x' : 'y',
          align: args.align || 'center',
        }),
    );
    flowPlace(layers, frame);
    if (layers.some((l) => !studioVisible(l, scene)))
      throw Error('The group falls outside the board. Reduce the spacing.');
  }
}

// Catalogue expansion runs in the tab. The paired client sees counts only.
// A master maps the three commercial fields, never model-generated prices.
async function studioCampaign(master, products, ctx) {
  if (!products.length || (doc.boards?.length || 0) + products.length * 6 > 1000)
    throw Error('Choose a smaller catalogue. The result exceeds the artboard limit.');
  const pages = [],
    samples = [],
    roles = ['title', 'price', 'cta'];
  const templates = new Map();
  if (master) {
    for (const role of roles) {
      const matches = master.layers.filter((l) => l.role === role);
      if (
        matches.length !== 1 ||
        matches[0].hidden ||
        matches[0].locked ||
        matches[0].brandLinks?.text
      )
        throw Error('Choose a generated direction with a headline, price and call to action.');
    }
    if (JSON.stringify(master).length * 6 * products.length > 60 * 1024 * 1024)
      throw Error(
        'This batch would exceed 60 MB. Choose an illustration direction or fewer products.',
      );
    for (const z of Object.keys(SIZES)) templates.set(z, resizedScene(master, z, 'adapt'));
  }
  const productSet = new Set([
    products[0],
    products[Math.floor(products.length / 2)],
    products.at(-1),
  ]);
  let total = projectChars(),
    checked = 0;
  for (const p of products)
    for (const lang of langs)
      for (const z of Object.keys(SIZES)) {
        const s = master ? copyScene(templates.get(z)) : copyScene(design(p, lang, z));
        if (master) {
          const fields = {
            title: p['name_' + lang],
            price: 'RM ' + p.price_myr,
            cta: p['cta_' + lang],
          };
          Object.assign(s, {
            lang,
            size: z,
            name: fields.title,
            price: p.price_myr,
            cta: fields.cta,
          });
          for (const l of s.layers) if (roles.includes(l.role)) l.text = fields[l.role];
        }
        total += JSON.stringify(s).length + 1500;
        if (total > 60 * 1024 * 1024)
          throw Error('This batch exceeds 60 MB. Choose fewer products or lighter artwork.');
        if (overflow(s))
          throw Error('Text did not fit on one or more boards. Try a different direction.');
        checked++;
        const item = {
          name: p.sku + ' · ' + lang.toUpperCase() + ' · ' + cap(z),
          scene: s,
          description: p['name_' + lang] + ' · RM ' + p.price_myr,
        };
        pages.push(item);
        if (
          products.length === 1 ||
          (productSet.has(p) && z === ['portrait', 'square', 'story'][[...productSet].indexOf(p)])
        )
          samples.push(await studioItem(item, false));
        if (checked % 18 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      }
  if (!ctx.current()) throw Error('Canvas changed during generation. Try again.');
  return studioPlan(samples, {
    ...ctx,
    pages,
    mode: 'campaign',
    title: 'Campaign preview',
    summary:
      products.length +
      ' products × 2 languages × 3 formats. ' +
      checked +
      ' new editable copies. Text fit checked on every board. Showing ' +
      samples.length +
      ' samples. Originals and approvals stay unchanged.',
  });
}
async function studioLocalCampaign(item) {
  return studioCampaign(item.scene, doc.products, { current: studioGuard(), agent: 'Lukis' });
}
function studioExport(s, args, ctx) {
  const product = args.scope === 'product';
  if (product && s.scope !== 'product')
    throw Error('Share all six versions before requesting a product export.');
  const ids = product ? s.cap.snapshot.ids : [key()];
  // A request may preselect the format, but only a human can start a download.
  return {
    exportOnly: true,
    changed: [],
    cleared: [],
    current: ctx.current,
    items: [],
    review(approved, discard, allowed) {
      dialog(
        'Review export',
        '<section id="studioExport"><p>Prepare ' +
          ids.length +
          ' ' +
          args.format.toUpperCase() +
          (ids.length === 1 ? ' design' : ' designs') +
          ' for local download? The assistant receives no files.</p>' +
          button('studioExportCancel', 'Discard', 'close') +
          button('studioExportOpen', 'Open export settings', 'download', 'primary') +
          '</section>',
      );
      act('studioExportCancel', () => {
        closeDialog();
        discard();
      });
      act('studioExportOpen', () => {
        if (!allowed() || !ctx.current()) return error('The shared design is no longer current.');
        if (!exportMenu('one')) return;
        $('scope').value = product ? 'six' : 'one';
        for (const input of $('exportForm').querySelectorAll('input[name=format]'))
          input.checked = input.value === args.format;
        $('scope').dispatchEvent(new Event('change', { bubbles: true }));
        approved();
      });
      return () => {
        if ($('studioExport')) closeDialog();
      };
    },
  };
}

async function studioTool(s, name, args, agent) {
  const cap = s.cap;
  const ctx = { agent, current: () => cap === s.cap && cap.isCurrent() };
  if (name === 'lukis_search_assets') return { data: studioAssets(args) };
  if (name === 'lukis_get_brand_kit') {
    const entries = studioBrand(s).map(({ kind, name, id, value }) =>
      kind === 'logo'
        ? { id: 'logo:' + id, kind, name }
        : { id, kind, name, value: kind === 'type' ? kitType(value) : value },
    );
    return { data: { entries } };
  }
  if (args.revision !== s.revision) throw Error('Read the current revision first.');
  let plan, items;
  if (name === 'lukis_create_design') {
    const brand = args.use_brand ? studioBrand(s) : [];
    const directions = await studioDirections(
      args.brief,
      { sku, lang, size: args.size || size },
      brand,
    );
    const drafts = [];
    for (const d of directions) drafts.push(await studioItem(d, args.refine !== false));
    plan = studioPlan(drafts, ctx);
  } else if (name === 'lukis_export_package') {
    plan = studioExport(s, args, ctx);
  } else if (name === 'lukis_batch_create') {
    if (s.scope !== 'product' || (args.scope === 'catalogue' && !s.catalogue))
      throw Error('Pair with product access and enable catalogue drafts for a full batch.');
    const master = args.preview_id ? studioInput(s, args) : null;
    if (master && master.mode !== 'create')
      throw Error('Select a generated direction for the master.');
    plan = await studioCampaign(
      master?.scene,
      args.scope === 'catalogue' ? doc.products : [row()],
      ctx,
    );
  } else if (name === 'lukis_compare_designs') {
    const last = s.preview;
    if (!last || last.id !== args.preview_id || last.plan.mode !== 'create')
      throw Error('Generate directions first.');
    items = last.plan.items;
    if (args.keep || args.type_from) {
      const indices = args.keep || items.map((_, i) => i + 1);
      const chosen = [...new Set(indices)].map((i) => items[i - 1]);
      if (chosen.includes(undefined)) throw Error('Invalid direction number.');
      if (args.type_from) {
        const donor = items[args.type_from - 1];
        if (!donor) throw Error('Choose a valid source for typography.');
        for (const [i, original] of chosen.entries()) {
          const scene = copyScene(original.scene);
          for (const l of scene.layers) {
            if (!l.role || l.brandLinks?.type || l.locked || !['text', 'button'].includes(l.kind))
              continue;
            const match = donor.scene.layers.find(
              (t) => t.role === l.role && ['text', 'button'].includes(t.kind),
            );
            if (!match) continue;
            setTypeface(l, match.font);
            l.weight = match.weight || 0;
            l.italic = !!match.italic;
          }
          chosen[i] = await studioItem(
            { name: original.name, scene, description: 'Type from ' + donor.name },
            true,
          );
        }
      }
      plan = studioPlan(chosen, ctx);
    }
  } else {
    const source = studioInput(s, args);
    const scene = copyScene(source.scene);
    let detail = source.name;
    if (name === 'lukis_generate_variants') {
      // An artboard resize must not bring off-screen source content into
      // the client's viewport. Only duplicate the layers in the grant.
      if (source.mode === 'edit')
        scene.layers = scene.layers.filter((l) => s.cap.snapshot.layers.some((a) => a.id === l.id));
      const variants = [];
      for (const z of new Set(args.sizes)) {
        const resized = resizedScene(scene, z, args.method || 'adapt');
        variants.push(
          await studioItem(
            {
              name: detail + ' · ' + z[0].toUpperCase() + z.slice(1),
              description: '1080 × ' + SIZES[z],
              scene: resized,
            },
            false,
          ),
        );
      }
      plan = studioPlan(variants, ctx);
    } else {
      if (name === 'lukis_edit_layers') {
        await studioLayerChanges(s, scene, args.edits);
        detail = 'Layer changes';
      } else if (name === 'lukis_auto_layout' || name === 'lukis_create_component') {
        studioArrange(scene, args, name === 'lukis_create_component');
        detail = name === 'lukis_create_component' ? 'Component · ' + args.name : 'Auto Layout';
      } else if (!['lukis_render_preview', 'lukis_critique_design'].includes(name))
        throw Error('Unknown tool.');
      const item = await studioItem(
        { scene, name: detail, description: source.description || '' },
        args.refine,
      );
      if (
        name === 'lukis_render_preview' ||
        (name === 'lukis_critique_design' && !item.fixes.length)
      )
        items = [item];
      else {
        if (overflow(item.scene)) throw Error('Text no longer fits. Adjust its frame or size.');
        plan = source.mode === 'edit' ? studioEditPlan(item, ctx) : studioPlan([item], ctx);
      }
    }
  }
  items = plan?.items || items;
  const data = {
    revision: s.revision,
    preview_id: plan ? crypto.randomUUID() : args.preview_id || null,
  };
  // Never disclose another product's names, prices, approvals, samples or image.
  if (plan?.mode === 'campaign') {
    data.generated = plan.changed.length;
    data.text_fit_checked = plan.changed.length;
    data.message = 'Draft ready for local review. All catalogue values remain in the editor.';
  } else if (plan?.exportOnly) {
    data.message =
      'Propose to let the designer review local export settings. No files leave the editor.';
  } else {
    data.directions = items.map((item, i) => ({
      index: plan || name === 'lukis_compare_designs' ? i + 1 : args.index || 1,
      name: item.name,
      size: item.scene.size,
      issues: item.issues.slice(0, 16),
      fixes: item.fixes.slice(0, 16),
      remaining: item.issues.length,
    }));
    if (items.length === 1) {
      const layers = studioGeometry(items[0].scene);
      if (enc.encode(JSON.stringify(layers)).length < 45000) data.layers = layers;
    }
    if (plan) {
      data.changed = plan.changed;
      data.cleared = plan.cleared;
    }
  }
  const png = plan?.mode === 'campaign' || plan?.exportOnly ? undefined : await studioSheet(items);
  if (!ctx.current()) throw Error('The canvas changed. Read it again.');
  if (enc.encode(JSON.stringify(data)).length > 59000)
    throw Error('Preview metadata exceeds the response limit.');
  if (plan) s.preview = { id: data.preview_id, plan };
  return { data, png };
}

// Links from the static site can preview templates, brand sets or the sample campaign.
// No remote files, arbitrary edits or persisted auto-applies from URL data.
function launch() {
  if (!location.hash) return;
  if (location.hash === '#invite') {
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    canvasInvites.launch();
    return;
  }
  if (location.hash === '#connect') {
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    connectAI();
    return;
  }
  const options = new URLSearchParams(location.hash.slice(1));
  const template = findTemplate(options.get('template'));
  const price = options.get('offer');
  const restaurant = RestaurantKit.parse(options);
  if (!restaurant && !template && !['12.90', '10.90', '8.90'].includes(price)) return;
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {}
  if (restaurant) {
    try {
      previewRestaurant(restaurant);
    } catch (err) {
      error(err);
    }
    return;
  }
  if (template) {
    applyTemplate(template);
    return;
  }
  const next = fresh(call({ op: 'csv', input: sample }));
  const demo = next.products.find((p) => p.sku === 'K17');
  if (!demo) return;
  demo.price_myr = price;
  next.focus = 'K17-en-portrait';
  reviewProject(next, 'Kopi Club sample · RM ' + price);
}

function previewRestaurant(config) {
  const restaurantKit = uid();
  const example = RestaurantKit.examples[config.kit || 'restaurant'];
  const pieces = Object.entries(example.pieces).map(([kind, label]) => {
    const format = kind === 'menu' ? 'portrait' : 'square';
    const title = config.restaurant + ' · ' + label;
    const product = {
      ...row(),
      sku: 'L' + restaurantKit + kind,
      name_en: title,
      name_ms: title,
      independent: true,
      restaurantKit,
      lang,
      size: format,
    };
    const scene = RestaurantKit.build(make(product, lang, format), config, kind);
    return { product, scene, label, preview: thumbSvg(render(scene)) };
  });
  dialog(
    config.restaurant,
    '<div class="kitPreview">' +
      pieces
        .map(({ label }) => '<figure><img alt=""><figcaption>' + label + '</figcaption></figure>')
        .join('') +
      '</div>' +
      '<p>Add three editable artboards to this project. You can undo them together.</p>' +
      button('addKit', 'Add to canvas', 'plus', 'primary'),
  );
  $('dialogBody')
    .querySelectorAll('.kitPreview img')
    .forEach((img, i) => {
      img.src = pieces[i].preview;
    });
  act('addKit', () => {
    closeDialog();
    addRestaurantKit(pieces);
  });
}

// Links from the static site can preview local templates or a fixed demo.
// No remote files, arbitrary edits or persisted auto-applies from URL data.
function launch() {
  if (!location.hash) return;
  const options = new URLSearchParams(location.hash.slice(1));
  const template = TEMPLATES.find((t) => t.id === options.get('template'));
  const price = options.get('offer');
  if (!template && !['12.90', '10.90', '8.90'].includes(price)) return;
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {}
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
